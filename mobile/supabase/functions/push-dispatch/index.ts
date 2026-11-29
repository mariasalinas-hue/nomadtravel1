// push-dispatch — decide QUÉ notificar y a QUIÉN, y lo manda por APNs.
//
// Se invoca siempre con el header x-push-secret = PUSH_DISPATCH_SECRET, en tres modos:
//
//   ?mode=event   Database Webhook (tiempo real):
//     • trip_services UPDATE  commission_paid false→true → "Tu comisión llegó a la agencia"
//                             paid_to_agent  false→true → "Comisión pagada"
//     • client_payments INSERT/UPDATE confirmed → true  → "Pago de cliente confirmado"
//
//   ?mode=daily   pg_cron 9:00 CDMX:
//     • Salidas de clientes: 30, 15, 7 y 2 días antes
//     • Pagos a proveedor: 3 días antes y el día que vencen
//     • Cobros del plan de pagos del cliente: 1 día antes
//     • Comisiones por cobrar: el día después de que termina el viaje, y otra vez a los 30 días si siguen sin reportarse
//     • Recordatorios del checklist del viaje el día que se activa cada etapa
//
//   ?mode=hourly  pg_cron cada hora:
//     • Eventos del equipo (comidas, juntas…): recordatorios a quienes aceptaron, según las
//       horas elegidas al crear el evento (p. ej. 1 semana, 1 día y 2 horas antes);
//       y un último aviso a quienes no han respondido, 1 día antes.
//
// La destinataria de los avisos de viajes es la dueña del viaje (sold_trips.created_by), como en el CRM.
// Cada aviso tiene una dedupe_key en push_log: aunque la función corra dos veces, no se repite.
//
// Deploy (desde mobile/):  supabase functions deploy push-dispatch --project-ref <STAGING> --no-verify-jwt
import { apnsConfigured } from '../_shared/apns.ts';
import { admin, json, corsHeaders } from '../_shared/http.ts';
import { deliver, money, ymd, daysBetween, fmtWhen, type Db, type Notice } from '../_shared/notify.ts';

const SECRET = Deno.env.get('PUSH_DISPATCH_SECRET') || '';

// Umbrales del checklist: misma tabla que src/components/utils/reminderTemplate.js (TIMELINE_THRESHOLD_DAYS)
const TIMELINE_THRESHOLD_DAYS: Record<string, number> = {
  '6_months': 180, '3_months': 90, '1.5_months': 45, '1_month': 30,
  '3_weeks': 21, '1-2_weeks': 14, '72-48_hours': 3, '24_hours': 1,
};

// Salidas: cuántos días antes se avisa y qué se dice
const DEPARTURE_STEPS: { days: number; title: (c: string) => string; body: (d: string) => string }[] = [
  { days: 30, title: (c) => `Falta 1 mes para el viaje de ${c}`, body: (d) => `${d} · revisa pagos pendientes, pasaportes y visas.` },
  { days: 15, title: (c) => `Faltan 15 días: ${c}`, body: (d) => `${d} · confirma servicios, traslados y asientos.` },
  { days: 7, title: (c) => `${c} sale en una semana`, body: (d) => `${d} · envía el itinerario final al cliente.` },
  { days: 2, title: (c) => `${c} sale en 2 días ✈️`, body: (d) => `${d} · revisa que todo esté confirmado.` },
];

async function tripsById(db: Db, ids: string[]) {
  if (!ids.length) return new Map();
  const { data } = await db
    .from('sold_trips').select('id, client_name, destination, start_date, end_date, created_by, is_deleted')
    .in('id', [...new Set(ids)]);
  return new Map((data || []).filter((t) => !t.is_deleted).map((t) => [t.id, t]));
}

/* ------------------------------ Eventos en tiempo real ------------------------------ */

async function fromEvent(db: Db, payload: Record<string, any>): Promise<Notice[]> {
  const { table, type, record: rec, old_record: old } = payload || {};
  if (!rec) return [];
  const out: Notice[] = [];

  if (table === 'trip_services' && type === 'UPDATE') {
    const trip = (await tripsById(db, [rec.sold_trip_id])).get(rec.sold_trip_id);
    if (!trip?.created_by) return [];
    if (rec.commission_paid && !old?.commission_paid) {
      out.push({ email: trip.created_by, category: 'comisiones', dedupeKey: `com_conf:${rec.id}`, route: '/mas/comisiones', threadId: `com:${trip.id}`,
        title: 'Tu comisión llegó a la agencia 🎉',
        body: `${rec.service_name} (${trip.client_name}) · ${money(rec.commission)} de comisión. Sigue el pago a ti.` });
    }
    if (rec.paid_to_agent && !old?.paid_to_agent) {
      out.push({ email: trip.created_by, category: 'comisiones', dedupeKey: `com_paid:${rec.id}`, route: '/mas/comisiones', threadId: `com:${trip.id}`,
        title: 'Comisión pagada 💸', body: `Se te pagó la comisión de ${rec.service_name} (${trip.client_name}).` });
    }
  }

  if (table === 'client_payments' && (type === 'INSERT' || type === 'UPDATE') && rec.confirmed === true && old?.confirmed !== true) {
    const trip = (await tripsById(db, [rec.sold_trip_id])).get(rec.sold_trip_id);
    if (trip?.created_by) {
      out.push({ email: trip.created_by, category: 'pagos_cliente', dedupeKey: `cp_conf:${rec.id}`, route: `/viajes/vendidos/${trip.id}`, threadId: trip.id,
        title: 'Pago de cliente confirmado', body: `${money(rec.amount_usd_fixed || rec.amount)} de ${trip.client_name} · ${trip.destination}` });
    }
  }
  return out;
}

/* ------------------------------ Resumen diario ------------------------------ */

async function daily(db: Db): Promise<Notice[]> {
  const today = ymd(0);
  const out: Notice[] = [];

  // 1) Salidas: 30, 15, 7 y 2 días antes
  const { data: departures } = await db
    .from('sold_trips').select('id, client_name, destination, start_date, created_by')
    .eq('is_deleted', false).in('start_date', DEPARTURE_STEPS.map((s) => ymd(s.days)));
  for (const t of departures || []) {
    const step = DEPARTURE_STEPS.find((s) => s.days === daysBetween(today, t.start_date));
    if (!t.created_by || !step) continue;
    out.push({ email: t.created_by, category: 'salidas', dedupeKey: `dep:${t.id}:${t.start_date}:${step.days}`, route: `/viajes/vendidos/${t.id}`, threadId: t.id,
      title: step.title(t.client_name), body: step.body(t.destination) });
  }

  // 2) Pagos a proveedor: vencen en 3 días y hoy (no pagados ni cancelados)
  const { data: svcs } = await db
    .from('trip_services').select('id, sold_trip_id, service_name, price, reservation_status, metadata')
    .in('metadata->>payment_due_date', [ymd(3), today]);
  const svcTrips = await tripsById(db, (svcs || []).map((s) => s.sold_trip_id));
  for (const s of svcs || []) {
    const st = s.reservation_status || s.metadata?.reservation_status;
    const trip = svcTrips.get(s.sold_trip_id);
    if (!trip?.created_by || st === 'pagado' || st === 'cancelado') continue;
    const isToday = s.metadata?.payment_due_date === today;
    out.push({ email: trip.created_by, category: 'pagos_proveedor', dedupeKey: `sup_due:${s.id}:${s.metadata?.payment_due_date}:${isToday ? 'd0' : 'd3'}`,
      route: `/viajes/vendidos/${trip.id}`, threadId: trip.id,
      title: isToday ? 'Hoy vence un pago a proveedor' : 'Pago a proveedor en 3 días',
      body: `${s.service_name} · ${trip.client_name} · ${money(s.price)}` });
  }

  // 3) Cobros del plan de pagos que vencen mañana
  const { data: plans } = await db
    .from('client_payment_plan').select('id, sold_trip_id, due_date, amount_due, amount_paid, status, is_deleted')
    .eq('due_date', ymd(1)).neq('status', 'pagado');
  const planTrips = await tripsById(db, (plans || []).map((p) => p.sold_trip_id));
  for (const p of plans || []) {
    const trip = planTrips.get(p.sold_trip_id);
    if (p.is_deleted || !trip?.created_by) continue;
    out.push({ email: trip.created_by, category: 'pagos_cliente', dedupeKey: `plan_due:${p.id}:${p.due_date}`, route: `/viajes/vendidos/${trip.id}`, threadId: trip.id,
      title: 'Mañana vence un pago del cliente', body: `${trip.client_name}: ${money((p.amount_due || 0) - (p.amount_paid || 0))} pendiente.` });
  }

  // 4) Comisiones por cobrar: el día después de terminar el viaje y a los 30 días si siguen sin reportarse
  //    (misma etapa "Por cobrar" de Mis Comisiones: viaje terminado, sin paid_to_agency/commission_paid/paid_to_agent)
  const { data: ended } = await db
    .from('sold_trips').select('id, client_name, destination, end_date, created_by')
    .eq('is_deleted', false).in('end_date', [ymd(-1), ymd(-30)]);
  if (ended?.length) {
    const { data: comms } = await db
      .from('trip_services').select('id, sold_trip_id, commission, paid_to_agency, commission_paid, paid_to_agent, reservation_status')
      .in('sold_trip_id', ended.map((t) => t.id)).gt('commission', 0);
    for (const t of ended) {
      if (!t.created_by) continue;
      const pending = (comms || []).filter((s) => s.sold_trip_id === t.id && !s.paid_to_agency && !s.commission_paid && !s.paid_to_agent && s.reservation_status !== 'cancelado');
      if (!pending.length) continue;
      const total = pending.reduce((a, s) => a + (Number(s.commission) || 0), 0);
      const first = t.end_date === ymd(-1);
      out.push({ email: t.created_by, category: 'comisiones', dedupeKey: `com_due:${t.id}:${first ? 'd1' : 'd30'}`, route: '/mas/comisiones', threadId: `com:${t.id}`,
        title: first ? `Terminó el viaje de ${t.client_name}` : `Comisiones aún sin cobrar: ${t.client_name}`,
        body: `${pending.length} comisión${pending.length > 1 ? 'es' : ''} por cobrar (${money(total)}). Repórtala${pending.length > 1 ? 's' : ''} cuando el proveedor pague.` });
    }
  }

  // 5) Checklist del viaje: el día en que se activa cada etapa (una notificación por viaje y etapa)
  const { data: upcoming } = await db
    .from('sold_trips').select('id, client_name, start_date, created_by')
    .eq('is_deleted', false).gt('start_date', today).lte('start_date', ymd(181));
  const byId = new Map((upcoming || []).map((t) => [t.id, t]));
  if (byId.size) {
    const { data: rems } = await db
      .from('trip_reminders').select('id, sold_trip_id, timeline_period, task, completed')
      .in('sold_trip_id', [...byId.keys()]).eq('completed', false).eq('is_deleted', false);
    const groups = new Map<string, { trip: any; tasks: string[] }>();
    for (const r of rems || []) {
      const trip = byId.get(r.sold_trip_id);
      const threshold = TIMELINE_THRESHOLD_DAYS[r.timeline_period];
      if (!trip?.created_by || threshold == null || daysBetween(today, trip.start_date) !== threshold) continue;
      const key = `${trip.id}:${r.timeline_period}`;
      if (!groups.has(key)) groups.set(key, { trip, tasks: [] });
      groups.get(key)!.tasks.push(r.task);
    }
    for (const [key, g] of groups) {
      out.push({ email: g.trip.created_by, category: 'recordatorios', dedupeKey: `rem:${key}`, route: `/viajes/vendidos/${g.trip.id}`, threadId: g.trip.id,
        title: `Pendientes: ${g.trip.client_name}`, body: g.tasks.length === 1 ? g.tasks[0] : `${g.tasks[0]} y ${g.tasks.length - 1} más` });
    }
  }
  return out;
}

/* ------------------------------ Eventos del equipo (cada hora) ------------------------------ */

const hoursLabel = (h: number) =>
  h >= 168 && h % 168 === 0 ? (h === 168 ? 'en una semana' : `en ${h / 168} semanas`)
  : h >= 24 && h % 24 === 0 ? (h === 24 ? 'mañana' : `en ${h / 24} días`)
  : h === 1 ? 'en 1 hora' : `en ${h} horas`;

async function hourly(db: Db): Promise<Notice[]> {
  const now = Date.now();
  const WINDOW = 65 * 60_000; // tolera retrasos del cron; la dedupe evita repetidos
  const out: Notice[] = [];
  const { data: events } = await db
    .from('team_events').select('id, title, location, starts_at, reminder_hours, created_by')
    .eq('is_cancelled', false)
    .gt('starts_at', new Date(now).toISOString())
    .lte('starts_at', new Date(now + 32 * 86_400_000).toISOString());
  if (!events?.length) return out;
  const { data: invites } = await db
    .from('team_event_invites').select('event_id, agent_email, status')
    .in('event_id', events.map((e) => e.id)).neq('status', 'rechazada');

  for (const e of events) {
    const start = Date.parse(e.starts_at);
    const when = fmtWhen(e.starts_at);
    const hours: number[] = Array.isArray(e.reminder_hours) && e.reminder_hours.length ? e.reminder_hours : [168, 24, 2];
    for (const inv of (invites || []).filter((i) => i.event_id === e.id)) {
      for (const h of hours) {
        const fire = start - h * 3_600_000;
        if (fire > now || fire <= now - WINDOW) continue;
        if (inv.status === 'aceptada') {
          out.push({ email: inv.agent_email, category: 'eventos', dedupeKey: `evt:${e.id}:${inv.agent_email}:${h}`, route: '/mas/eventos', threadId: `evt:${e.id}`,
            title: `${e.title} · ${hoursLabel(h)}`, body: `${when}${e.location ? ` · ${e.location}` : ''}` });
        } else if (inv.status === 'pendiente' && h === 24) {
          out.push({ email: inv.agent_email, category: 'eventos', dedupeKey: `evt_rsvp:${e.id}:${inv.agent_email}`, route: '/mas/eventos', threadId: `evt:${e.id}`,
            title: `¿Vas a ${e.title}?`, body: `Es mañana (${when}). Responde la invitación.` });
        }
      }
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!SECRET || req.headers.get('x-push-secret') !== SECRET) return json({ error: 'No autorizado' }, 401);
  if (!apnsConfigured()) return json({ error: 'APNs no está configurado' }, 503);

  const mode = new URL(req.url).searchParams.get('mode') || 'event';
  const db = admin();
  try {
    const notices =
      mode === 'daily' ? await daily(db)
      : mode === 'hourly' ? await hourly(db)
      : await fromEvent(db, await req.json().catch(() => ({})));
    return json({ ok: true, mode, ...(await deliver(db, notices)) });
  } catch (e) {
    console.error('push-dispatch', e);
    return json({ error: 'Error al procesar notificaciones' }, 500);
  }
});
