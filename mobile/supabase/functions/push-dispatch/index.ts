// push-dispatch — decide QUÉ notificar y a QUIÉN, y lo manda por APNs.
//
// Se invoca de dos formas (siempre con el header x-push-secret = PUSH_DISPATCH_SECRET):
//   1) ?mode=event  → Database Webhook de Supabase cuando cambia una fila:
//        • trip_services UPDATE: commission_paid false→true  ("Comisión confirmada")
//                                 paid_to_agent  false→true  ("Comisión pagada")
//        • client_payments INSERT/UPDATE: confirmed → true    ("Pago de cliente confirmado")
//   2) ?mode=daily  → pg_cron una vez al día (9:00 hora de CDMX):
//        • pagos a proveedor que vencen en 3 días y hoy
//        • salidas de clientes en 2 días
//        • cobros del plan de pagos del cliente que vencen mañana
//        • recordatorios de viaje que se activan hoy (misma regla que el CRM)
//
// Cada aviso tiene una "dedupe_key" en push_log: aunque la función corra dos veces,
// la agente no recibe el mismo aviso repetido.
//
// La agente destinataria es la dueña del viaje (sold_trips.created_by), igual que en el CRM.
//
// Deploy (desde mobile/):
//   supabase functions deploy push-dispatch --project-ref <STAGING> --no-verify-jwt
import { sendApns, apnsConfigured, type PushMessage } from '../_shared/apns.ts';
import { admin, json, corsHeaders, type Category } from '../_shared/http.ts';

const SECRET = Deno.env.get('PUSH_DISPATCH_SECRET') || '';
const TZ = 'America/Mexico_City';

// Umbrales de recordatorios: misma tabla que src/components/utils/reminderTemplate.js (TIMELINE_THRESHOLD_DAYS)
const TIMELINE_THRESHOLD_DAYS: Record<string, number> = {
  '6_months': 180, '3_months': 90, '1.5_months': 45, '1_month': 30,
  '3_weeks': 21, '1-2_weeks': 14, '72-48_hours': 3, '24_hours': 1,
};

type Db = ReturnType<typeof admin>;
interface Notice extends PushMessage {
  email: string;
  category: Category;
  dedupeKey: string;
}

const money = (n: unknown) => `$${Math.round(Number(n) || 0).toLocaleString('en-US')}`;

// Fecha YYYY-MM-DD en CDMX, desplazada `offset` días
function ymd(offset = 0): string {
  const d = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
const daysBetween = (fromYmd: string, toYmd: string) =>
  Math.round((Date.parse(`${toYmd}T12:00:00Z`) - Date.parse(`${fromYmd}T12:00:00Z`)) / 86_400_000);

async function tripsById(db: Db, ids: string[]) {
  if (!ids.length) return new Map();
  const { data } = await db.from('sold_trips').select('id, client_name, destination, start_date, created_by, is_deleted').in('id', [...new Set(ids)]);
  return new Map((data || []).filter((t) => !t.is_deleted).map((t) => [t.id, t]));
}

/* ------------------------------ Eventos (webhooks) ------------------------------ */

async function fromEvent(db: Db, payload: Record<string, any>): Promise<Notice[]> {
  const { table, type, record: rec, old_record: old } = payload || {};
  if (!rec) return [];
  const out: Notice[] = [];

  if (table === 'trip_services' && type === 'UPDATE') {
    const trip = (await tripsById(db, [rec.sold_trip_id])).get(rec.sold_trip_id);
    if (!trip?.created_by) return [];
    const route = `/viajes/vendidos/${trip.id}`;
    if (rec.commission_paid && !old?.commission_paid) {
      out.push({ email: trip.created_by, category: 'comisiones', dedupeKey: `com_conf:${rec.id}`, route, threadId: trip.id,
        title: 'Comisión confirmada', body: `Administración confirmó la comisión de ${rec.service_name} (${trip.client_name}).` });
    }
    if (rec.paid_to_agent && !old?.paid_to_agent) {
      out.push({ email: trip.created_by, category: 'comisiones', dedupeKey: `com_paid:${rec.id}`, route: '/mas/comisiones', threadId: trip.id,
        title: 'Comisión pagada 💸', body: `Se te pagó la comisión de ${rec.service_name} (${trip.client_name}).` });
    }
  }

  if (table === 'client_payments' && (type === 'INSERT' || type === 'UPDATE')) {
    if (rec.confirmed === true && old?.confirmed !== true) {
      const trip = (await tripsById(db, [rec.sold_trip_id])).get(rec.sold_trip_id);
      if (trip?.created_by) {
        out.push({ email: trip.created_by, category: 'pagos_cliente', dedupeKey: `cp_conf:${rec.id}`, route: `/viajes/vendidos/${trip.id}`, threadId: trip.id,
          title: 'Pago de cliente confirmado', body: `${money(rec.amount_usd_fixed || rec.amount)} de ${trip.client_name} · ${trip.destination}` });
      }
    }
  }
  return out;
}

/* ------------------------------ Resumen diario (cron) ------------------------------ */

async function daily(db: Db): Promise<Notice[]> {
  const today = ymd(0);
  const out: Notice[] = [];

  // 1) Pagos a proveedor: vencen en 3 días y hoy (no pagados ni cancelados)
  const due = [ymd(3), today];
  const { data: svcs } = await db
    .from('trip_services')
    .select('id, sold_trip_id, service_name, price, reservation_status, metadata')
    .in('metadata->>payment_due_date', due);
  const svcTrips = await tripsById(db, (svcs || []).map((s) => s.sold_trip_id));
  for (const s of svcs || []) {
    const st = s.reservation_status || s.metadata?.reservation_status;
    const trip = svcTrips.get(s.sold_trip_id);
    if (!trip?.created_by || st === 'pagado' || st === 'cancelado') continue;
    const dueDate = s.metadata?.payment_due_date;
    const isToday = dueDate === today;
    out.push({ email: trip.created_by, category: 'pagos_proveedor', dedupeKey: `sup_due:${s.id}:${dueDate}:${isToday ? 'd0' : 'd3'}`,
      route: `/viajes/vendidos/${trip.id}`, threadId: trip.id,
      title: isToday ? 'Hoy vence un pago a proveedor' : 'Pago a proveedor en 3 días',
      body: `${s.service_name} · ${trip.client_name} · ${money(s.price)}` });
  }

  // 2) Salidas en 2 días
  const { data: departures } = await db
    .from('sold_trips').select('id, client_name, destination, start_date, created_by')
    .eq('is_deleted', false).eq('start_date', ymd(2));
  for (const t of departures || []) {
    if (!t.created_by) continue;
    out.push({ email: t.created_by, category: 'salidas', dedupeKey: `dep:${t.id}:${t.start_date}`, route: `/viajes/vendidos/${t.id}`, threadId: t.id,
      title: `${t.client_name} sale en 2 días ✈️`, body: `${t.destination}. Revisa que todo esté confirmado.` });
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

  // 4) Recordatorios de viaje que se activan hoy (una notificación por viaje y etapa)
  const { data: upcoming } = await db
    .from('sold_trips').select('id, client_name, start_date, created_by')
    .eq('is_deleted', false).gt('start_date', today).lte('start_date', ymd(181));
  const byId = new Map((upcoming || []).map((t) => [t.id, t]));
  if (byId.size) {
    const { data: rems } = await db
      .from('trip_reminders').select('id, sold_trip_id, timeline_period, task, completed')
      .in('sold_trip_id', [...byId.keys()]).eq('completed', false).eq('is_deleted', false);
    const groups = new Map<string, { trip: any; period: string; tasks: string[] }>();
    for (const r of rems || []) {
      const trip = byId.get(r.sold_trip_id);
      const threshold = TIMELINE_THRESHOLD_DAYS[r.timeline_period];
      if (!trip?.created_by || threshold == null) continue;
      if (daysBetween(today, trip.start_date) !== threshold) continue; // solo el día en que se activa
      const key = `${trip.id}:${r.timeline_period}`;
      if (!groups.has(key)) groups.set(key, { trip, period: r.timeline_period, tasks: [] });
      groups.get(key)!.tasks.push(r.task);
    }
    for (const [key, g] of groups) {
      out.push({ email: g.trip.created_by, category: 'recordatorios', dedupeKey: `rem:${key}`, route: `/viajes/vendidos/${g.trip.id}`, threadId: g.trip.id,
        title: `Pendientes: ${g.trip.client_name}`,
        body: g.tasks.length === 1 ? g.tasks[0] : `${g.tasks[0]} y ${g.tasks.length - 1} más` });
    }
  }
  return out;
}

/* ------------------------------ Envío ------------------------------ */

async function deliver(db: Db, notices: Notice[]) {
  let sent = 0, skipped = 0, failed = 0;
  for (const n of notices) {
    const email = n.email.toLowerCase().trim();
    // Reservar la dedupe_key primero: si ya existe, este aviso ya se mandó.
    const { error: dupErr } = await db.from('push_log').insert({ dedupe_key: n.dedupeKey, agent_email: email, kind: n.category, title: n.title, body: n.body });
    if (dupErr) { skipped++; continue; }

    const { data: devices } = await db.from('push_devices').select('id, token, apns_env, prefs').eq('agent_email', email).eq('enabled', true);
    let delivered = 0;
    for (const d of devices || []) {
      if (d.prefs?.[n.category] === false) continue; // la agente apagó esta categoría
      const r = await sendApns(d.token, d.apns_env, n);
      if (r.ok) delivered++;
      else {
        failed++;
        if (r.invalidToken) await db.from('push_devices').update({ enabled: false }).eq('id', d.id);
        console.warn('APNs', r.status, r.reason);
      }
    }
    await db.from('push_log').update({ sent_count: delivered }).eq('dedupe_key', n.dedupeKey);
    sent += delivered;
  }
  return { notices: notices.length, sent, skipped, failed };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!SECRET || req.headers.get('x-push-secret') !== SECRET) return json({ error: 'No autorizado' }, 401);
  if (!apnsConfigured()) return json({ error: 'APNs no está configurado' }, 503);

  const mode = new URL(req.url).searchParams.get('mode') || 'event';
  const db = admin();
  try {
    const notices = mode === 'daily' ? await daily(db) : await fromEvent(db, await req.json().catch(() => ({})));
    return json({ ok: true, mode, ...(await deliver(db, notices)) });
  } catch (e) {
    console.error('push-dispatch', e);
    return json({ error: 'Error al procesar notificaciones' }, 500);
  }
});
