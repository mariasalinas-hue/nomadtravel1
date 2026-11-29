// Entrega de avisos: dedupe en push_log → dispositivos activos de la agente → APNs.
import { sendApns, type PushMessage } from './apns.ts';
import type { admin, Category } from './http.ts';

export type Db = ReturnType<typeof admin>;

export interface Notice extends PushMessage {
  email: string;
  category: Category;
  /** Identificador único del aviso: si ya existe en push_log, no se vuelve a mandar. */
  dedupeKey: string;
}

export const TZ = 'America/Mexico_City';

export const money = (n: unknown) => `$${Math.round(Number(n) || 0).toLocaleString('en-US')}`;

// Fecha YYYY-MM-DD en CDMX, desplazada `offset` días
export function ymd(offset = 0): string {
  const d = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export const daysBetween = (fromYmd: string, toYmd: string) =>
  Math.round((Date.parse(`${toYmd}T12:00:00Z`) - Date.parse(`${fromYmd}T12:00:00Z`)) / 86_400_000);

// "vie 5 dic, 14:00" en hora de CDMX
export function fmtWhen(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat('es-MX', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(d);
  const time = new Intl.DateTimeFormat('es-MX', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${date.replace(/\./g, '')}, ${time}`;
}

export async function deliver(db: Db, notices: Notice[]) {
  let sent = 0, skipped = 0, failed = 0;
  for (const n of notices) {
    const email = n.email.toLowerCase().trim();
    // Reservar la dedupe_key primero: si ya existe, este aviso ya se mandó.
    const { error: dupErr } = await db
      .from('push_log')
      .insert({ dedupe_key: n.dedupeKey, agent_email: email, kind: n.category, title: n.title, body: n.body });
    if (dupErr) { skipped++; continue; }

    const { data: devices } = await db
      .from('push_devices').select('id, token, apns_env, prefs').eq('agent_email', email).eq('enabled', true);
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
