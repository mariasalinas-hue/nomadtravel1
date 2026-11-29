-- ════════════════════════════════════════════════════════════════════════════
-- Eventos del equipo con invitaciones y recordatorios push (Nomad App)
-- Estado: autorizado para el ambiente de PRUEBAS (staging). No aplicar en producción
-- sin una nueva autorización. Requiere 001_push_notifications.sql.
-- Solo tablas nuevas; no modifica tablas existentes del CRM.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.team_events (
  id             uuid primary key default gen_random_uuid(),
  title          text not null,
  description    text,
  location       text,
  starts_at      timestamptz not null,
  reminder_hours int[] not null default '{168,24,2}',   -- 1 semana, 1 día y 2 horas antes
  created_by     text not null,                          -- correo de quien organiza
  is_cancelled   boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists team_events_starts_idx on public.team_events (starts_at) where not is_cancelled;

create table if not exists public.team_event_invites (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.team_events(id) on delete cascade,
  agent_email  text not null,
  status       text not null default 'pendiente' check (status in ('pendiente', 'aceptada', 'rechazada')),
  responded_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (event_id, agent_email)
);
create index if not exists team_event_invites_agent_idx on public.team_event_invites (agent_email);

-- Solo accesibles desde edge functions (service role); la anon key no puede leerlas ni escribirlas.
alter table public.team_events        enable row level security;
alter table public.team_event_invites enable row level security;
revoke all on public.team_events        from anon, authenticated;
revoke all on public.team_event_invites from anon, authenticated;

-- Recordatorios de eventos: cada hora (minuto 5)
-- select cron.schedule(
--   'nomad-push-hourly',
--   '5 * * * *',
--   $$ select net.http_post(
--        url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/push-dispatch?mode=hourly',
--        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', '<PUSH_DISPATCH_SECRET>'),
--        body    := '{}'::jsonb
--      ) $$
-- );

-- REVERTIR
-- select cron.unschedule('nomad-push-hourly');
-- drop table if exists public.team_event_invites;
-- drop table if exists public.team_events;
