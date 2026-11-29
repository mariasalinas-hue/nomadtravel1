// Eventos del equipo (comidas, juntas…) con invitaciones.
// Datos conectados: edge function `team-events` con la sesión de Clerk (las tablas no son
// accesibles con la anon key). Modo demo: almacén local con datos ficticios.
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/clerk-react';
import { DEMO_AGENT } from '@m/data/seed';
import { FEATURES } from '@m/lib/mode';

const IS_DEMO = __NOMAD_DATA_MODE__ === 'mock';
const ENDPOINT = `${(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/team-events`;

export const REMINDER_OPTIONS = [
  { hours: 336, label: '2 semanas antes' },
  { hours: 168, label: '1 semana antes' },
  { hours: 72, label: '3 días antes' },
  { hours: 24, label: '1 día antes' },
  { hours: 4, label: '4 horas antes' },
  { hours: 2, label: '2 horas antes' },
];

/* ------------------------------ Modo demo ------------------------------ */
const KEY = 'nomad_mock_events_v1';
const DEMO_TEAM = [
  { email: 'otra.agente@nomad.test', full_name: 'Agente Externa' },
  { email: 'sofia.demo@nomad.test', full_name: 'Sofía Demo' },
  { email: 'lucia.demo@nomad.test', full_name: 'Lucía Prueba' },
  { email: 'admin.demo@nomad.test', full_name: 'Administración Demo' },
];
const inDays = (d, h = 14) => {
  const x = new Date();
  x.setDate(x.getDate() + d);
  x.setHours(h, 0, 0, 0);
  return x.toISOString();
};
function demoStore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* noop */ }
  const me = DEMO_AGENT.email;
  const seed = {
    events: [
      { id: 'evt-1', title: 'Comida de fin de año', location: 'Restaurante Demo, Polanco', description: 'Comida del equipo para cerrar el año.', starts_at: inDays(6), reminder_hours: [168, 24, 2], created_by: 'admin.demo@nomad.test', is_cancelled: false },
      { id: 'evt-2', title: 'Capacitación Virtuoso', location: 'Oficina', description: 'Novedades del programa 2027.', starts_at: inDays(12, 10), reminder_hours: [24, 2], created_by: me, is_cancelled: false },
    ],
    invites: [
      { event_id: 'evt-1', agent_email: 'admin.demo@nomad.test', status: 'aceptada' },
      { event_id: 'evt-1', agent_email: me, status: 'pendiente' },
      { event_id: 'evt-1', agent_email: 'sofia.demo@nomad.test', status: 'aceptada' },
      { event_id: 'evt-1', agent_email: 'lucia.demo@nomad.test', status: 'aceptada' },
      { event_id: 'evt-2', agent_email: me, status: 'aceptada' },
      { event_id: 'evt-2', agent_email: 'sofia.demo@nomad.test', status: 'pendiente' },
      { event_id: 'evt-2', agent_email: 'otra.agente@nomad.test', status: 'rechazada' },
    ],
  };
  save(seed);
  return seed;
}
function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* noop */ }
}
const nameOf = (email) => (email === DEMO_AGENT.email ? DEMO_AGENT.full_name : DEMO_TEAM.find((a) => a.email === email)?.full_name || email);

async function demoCall(body) {
  await new Promise((r) => setTimeout(r, 150));
  const s = demoStore();
  const me = DEMO_AGENT.email;
  switch (body.action) {
    case 'agents':
      return { agents: DEMO_TEAM };
    case 'list': {
      const mine = new Set(s.invites.filter((i) => i.agent_email === me).map((i) => i.event_id));
      return {
        events: s.events
          .filter((e) => mine.has(e.id))
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
          .map((e) => {
            const attendees = s.invites.filter((i) => i.event_id === e.id).map((i) => ({ ...i, full_name: nameOf(i.agent_email) }));
            return { ...e, is_owner: e.created_by === me, my_status: attendees.find((a) => a.agent_email === me)?.status, attendees, creator_name: nameOf(e.created_by) };
          }),
      };
    }
    case 'create': {
      const id = `evt-${Date.now()}`;
      s.events.push({ id, title: body.title, location: body.location || null, description: body.description || null, starts_at: body.starts_at, reminder_hours: body.reminder_hours, created_by: me, is_cancelled: false });
      s.invites.push({ event_id: id, agent_email: me, status: 'aceptada' }, ...body.invitees.map((email) => ({ event_id: id, agent_email: email, status: 'pendiente' })));
      save(s);
      return { ok: true };
    }
    case 'respond': {
      const inv = s.invites.find((i) => i.event_id === body.event_id && i.agent_email === me);
      if (inv) inv.status = body.status;
      save(s);
      return { ok: true };
    }
    case 'cancel': {
      const e = s.events.find((x) => x.id === body.event_id && x.created_by === me);
      if (e) e.is_cancelled = true;
      save(s);
      return { ok: true };
    }
    default:
      throw new Error('Acción no válida');
  }
}

/* ------------------------------ Hooks ------------------------------ */
function useCall() {
  const { getToken } = useAuth();
  return async (body) => {
    if (IS_DEMO) return demoCall(body);
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getToken()}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  };
}

export function useTeamEvents() {
  const call = useCall();
  return useQuery({ queryKey: ['teamEvents'], queryFn: async () => (await call({ action: 'list' })).events || [], staleTime: 30_000, enabled: FEATURES.teamEvents });
}

export function useTeamAgents(enabled = true) {
  const call = useCall();
  return useQuery({ queryKey: ['teamAgents'], queryFn: async () => (await call({ action: 'agents' })).agents || [], staleTime: 5 * 60_000, enabled });
}

export function useTeamEventActions() {
  const call = useCall();
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['teamEvents'] });
  return {
    create: useMutation({ mutationFn: (data) => call({ action: 'create', ...data }), onSuccess: done }),
    respond: useMutation({ mutationFn: ({ event_id, status }) => call({ action: 'respond', event_id, status }), onSuccess: done }),
    cancel: useMutation({ mutationFn: (event_id) => call({ action: 'cancel', event_id }), onSuccess: done }),
  };
}
