// team-events — eventos internos del equipo (comidas, juntas, capacitaciones…) con invitaciones.
//
// Cualquier agente puede crear un evento e invitar a compañeras. Las invitadas reciben un push
// al momento, aceptan o rechazan desde la app, y las que aceptan reciben recordatorios
// (los manda push-dispatch?mode=hourly según `reminder_hours`).
//
// Seguridad: exige la sesión de Clerk; el correo se toma del token verificado. Las tablas
// team_events / team_event_invites no son accesibles con la anon key (RLS sin políticas).
//
// Acciones (POST JSON):
//   { action: "list" }                                  → eventos donde participo (próximos y últimos 7 días)
//   { action: "agents" }                                → compañeras que puedo invitar
//   { action: "create", title, starts_at, location?, description?, reminder_hours?, invitees: [email] }
//   { action: "respond", event_id, status: "aceptada" | "rechazada" }
//   { action: "cancel", event_id }                      → solo quien lo creó
//
// Deploy (desde mobile/):  supabase functions deploy team-events --project-ref <STAGING> --no-verify-jwt
import { verifyClerkRequest, AuthError } from '../_shared/clerk.ts';
import { apnsConfigured } from '../_shared/apns.ts';
import { admin, json, corsHeaders } from '../_shared/http.ts';
import { deliver, fmtWhen, type Notice } from '../_shared/notify.ts';

const ALLOWED_HOURS = [720, 336, 168, 72, 48, 24, 4, 2, 1]; // 30d, 2sem, 1sem, 3d, 2d, 1d, 4h, 2h, 1h
const clean = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  let me;
  try {
    me = await verifyClerkRequest(req);
  } catch (e) {
    return json({ error: e instanceof AuthError ? e.message : 'No autorizado' }, 401);
  }
  const body = await req.json().catch(() => ({}));
  const db = admin();
  const action = String(body.action || 'list');

  if (action === 'agents') {
    const { data, error } = await db.from('users').select('email, full_name, is_active');
    if (error) return json({ error: 'No se pudo cargar el equipo' }, 500);
    const agents = (data || [])
      .filter((u) => u.email && u.is_active !== false && u.email.toLowerCase() !== me.email)
      .map((u) => ({ email: u.email.toLowerCase(), full_name: u.full_name || u.email }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
    return json({ agents });
  }

  if (action === 'list') {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: mine } = await db.from('team_event_invites').select('event_id').eq('agent_email', me.email);
    const ids = (mine || []).map((i) => i.event_id);
    if (!ids.length) return json({ events: [] });
    const [{ data: events }, { data: invites }, { data: users }] = await Promise.all([
      db.from('team_events').select('*').in('id', ids).gte('starts_at', since).order('starts_at'),
      db.from('team_event_invites').select('event_id, agent_email, status').in('event_id', ids),
      db.from('users').select('email, full_name'),
    ]);
    const names = new Map((users || []).map((u) => [String(u.email).toLowerCase(), u.full_name || u.email]));
    return json({
      events: (events || []).map((e) => {
        const att = (invites || []).filter((i) => i.event_id === e.id).map((i) => ({ ...i, full_name: names.get(i.agent_email) || i.agent_email }));
        return { ...e, is_owner: e.created_by === me.email, my_status: att.find((a) => a.agent_email === me.email)?.status || 'pendiente', attendees: att, creator_name: names.get(e.created_by) || e.created_by };
      }),
    });
  }

  if (action === 'create') {
    const title = clean(body.title, 120);
    const startsAt = new Date(String(body.starts_at || ''));
    if (!title) return json({ error: 'Escribe el nombre del evento' }, 400);
    if (isNaN(startsAt.getTime()) || startsAt.getTime() < Date.now()) return json({ error: 'La fecha debe ser futura' }, 400);
    const invitees: string[] = [...new Set<string>((Array.isArray(body.invitees) ? body.invitees : []).map((x: unknown) => clean(x, 200).toLowerCase()).filter(Boolean))]
      .filter((e) => e !== me.email)
      .slice(0, 100);
    if (!invitees.length) return json({ error: 'Invita al menos a una persona' }, 400);
    const hours = (Array.isArray(body.reminder_hours) ? body.reminder_hours : [168, 24, 2]).map(Number).filter((h: number) => ALLOWED_HOURS.includes(h));

    const { data: ev, error } = await db.from('team_events').insert({
      title, starts_at: startsAt.toISOString(), location: clean(body.location, 200) || null,
      description: clean(body.description, 2000) || null, reminder_hours: hours.length ? hours : [24], created_by: me.email,
    }).select().single();
    if (error || !ev) return json({ error: 'No se pudo crear el evento' }, 500);

    const rows = [{ event_id: ev.id, agent_email: me.email, status: 'aceptada', responded_at: new Date().toISOString() },
      ...invitees.map((email) => ({ event_id: ev.id, agent_email: email, status: 'pendiente' }))];
    const { error: invErr } = await db.from('team_event_invites').insert(rows);
    if (invErr) {
      await db.from('team_events').delete().eq('id', ev.id);
      return json({ error: 'No se pudieron crear las invitaciones' }, 500);
    }
    if (apnsConfigured()) {
      const { data: u } = await db.from('users').select('full_name').eq('email', me.email).maybeSingle();
      const from = u?.full_name || me.email;
      const notices: Notice[] = invitees.map((email) => ({
        email, category: 'eventos', dedupeKey: `evt_inv:${ev.id}:${email}`, route: '/mas/eventos', threadId: `evt:${ev.id}`,
        title: `${from} te invitó: ${title}`, body: `${fmtWhen(ev.starts_at)}${ev.location ? ` · ${ev.location}` : ''}. ¿Vas?`,
      }));
      await deliver(db, notices);
    }
    return json({ ok: true, event: ev });
  }

  if (action === 'respond') {
    const status = body.status === 'aceptada' ? 'aceptada' : body.status === 'rechazada' ? 'rechazada' : null;
    if (!status) return json({ error: 'Respuesta no válida' }, 400);
    const { data: inv } = await db.from('team_event_invites').select('id, status').eq('event_id', body.event_id).eq('agent_email', me.email).maybeSingle();
    if (!inv) return json({ error: 'No tienes invitación a este evento' }, 404);
    const { data: ev } = await db.from('team_events').select('id, title, created_by, is_cancelled').eq('id', body.event_id).maybeSingle();
    if (!ev || ev.is_cancelled) return json({ error: 'El evento ya no está disponible' }, 410);
    await db.from('team_event_invites').update({ status, responded_at: new Date().toISOString() }).eq('id', inv.id);
    // Avisar a quien organizó (solo la primera vez que cambia a esa respuesta)
    if (apnsConfigured() && inv.status !== status && ev.created_by !== me.email) {
      const { data: u } = await db.from('users').select('full_name').eq('email', me.email).maybeSingle();
      await deliver(db, [{
        email: ev.created_by, category: 'eventos', dedupeKey: `evt_rsvp_ans:${ev.id}:${me.email}:${status}`, route: '/mas/eventos', threadId: `evt:${ev.id}`,
        title: `${u?.full_name || me.email} ${status === 'aceptada' ? 'va' : 'no va'} a ${ev.title}`, body: status === 'aceptada' ? 'Aceptó tu invitación 🎉' : 'Rechazó tu invitación.',
      }]);
    }
    return json({ ok: true, status });
  }

  if (action === 'cancel') {
    const { data: ev } = await db.from('team_events').select('id, title, starts_at, created_by').eq('id', body.event_id).maybeSingle();
    if (!ev || ev.created_by !== me.email) return json({ error: 'Solo quien organizó puede cancelar' }, 403);
    await db.from('team_events').update({ is_cancelled: true }).eq('id', ev.id);
    if (apnsConfigured()) {
      const { data: invs } = await db.from('team_event_invites').select('agent_email, status').eq('event_id', ev.id).neq('status', 'rechazada');
      await deliver(db, (invs || []).filter((i) => i.agent_email !== me.email).map((i) => ({
        email: i.agent_email, category: 'eventos', dedupeKey: `evt_cancel:${ev.id}:${i.agent_email}`, route: '/mas/eventos', threadId: `evt:${ev.id}`,
        title: `Se canceló: ${ev.title}`, body: fmtWhen(ev.starts_at),
      })));
    }
    return json({ ok: true });
  }

  return json({ error: 'Acción no válida' }, 400);
});
