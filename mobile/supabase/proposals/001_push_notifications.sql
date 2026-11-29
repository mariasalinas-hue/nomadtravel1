-- ════════════════════════════════════════════════════════════════════════════
-- PROPUESTA — Notificaciones push de Nomad App
-- Estado: autorizada para el ambiente de PRUEBAS (staging). No aplicar en producción
-- sin una nueva autorización.
--
-- Qué agrega (solo tablas nuevas; no modifica ninguna tabla existente del CRM):
--   • push_devices : iPhones/iPads registrados por agente + preferencias por categoría
--   • push_log     : bitácora y candado anti-duplicados de cada aviso enviado
-- Seguridad: RLS activado y SIN políticas → la anon key (que va en el CRM y en la app)
-- no puede leer ni escribir estas tablas. Solo las edge functions con service role.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.push_devices (
  id            uuid primary key default gen_random_uuid(),
  token         text not null unique,                 -- token de APNs del dispositivo
  agent_email   text not null,                        -- dueña (de la sesión de Clerk verificada)
  clerk_user_id text,
  platform      text not null default 'ios',
  apns_env      text not null default 'production' check (apns_env in ('production', 'development')),
  prefs         jsonb not null default '{}'::jsonb,   -- { pagos_proveedor, salidas, pagos_cliente, comisiones, recordatorios }
  enabled       boolean not null default true,
  app_version   text,
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index if not exists push_devices_agent_idx on public.push_devices (agent_email) where enabled;

create table if not exists public.push_log (
  id          bigserial primary key,
  dedupe_key  text not null unique,
  agent_email text not null,
  kind        text not null,
  title       text,
  body        text,
  sent_count  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists push_log_agent_idx on public.push_log (agent_email, created_at desc);

alter table public.push_devices enable row level security;
alter table public.push_log     enable row level security;
revoke all on public.push_devices from anon, authenticated;
revoke all on public.push_log     from anon, authenticated;
-- (sin CREATE POLICY a propósito)


-- ════════════════════════════════════════════════════════════════════════════
-- DISPARADORES (eventos en tiempo real) → push-dispatch?mode=event
-- Equivale a crear "Database Webhooks" en el dashboard de Supabase.
-- Reemplazar <PROJECT_REF> y <PUSH_DISPATCH_SECRET> antes de ejecutar.
-- ════════════════════════════════════════════════════════════════════════════

-- create trigger nomad_push_trip_services
--   after update on public.trip_services
--   for each row
--   when (old.commission_paid is distinct from new.commission_paid
--      or old.paid_to_agent  is distinct from new.paid_to_agent)
--   execute function supabase_functions.http_request(
--     'https://<PROJECT_REF>.supabase.co/functions/v1/push-dispatch?mode=event',
--     'POST',
--     '{"Content-Type":"application/json","x-push-secret":"<PUSH_DISPATCH_SECRET>"}',
--     '{}',
--     '5000'
--   );

-- create trigger nomad_push_client_payments
--   after insert or update on public.client_payments
--   for each row
--   when (new.confirmed is true)
--   execute function supabase_functions.http_request(
--     'https://<PROJECT_REF>.supabase.co/functions/v1/push-dispatch?mode=event',
--     'POST',
--     '{"Content-Type":"application/json","x-push-secret":"<PUSH_DISPATCH_SECRET>"}',
--     '{}',
--     '5000'
--   );


-- ════════════════════════════════════════════════════════════════════════════
-- RESUMEN DIARIO → push-dispatch?mode=daily a las 9:00 CDMX (15:00 UTC; CDMX ya no usa horario de verano)
-- Requiere extensiones pg_cron y pg_net (Database → Extensions).
-- ════════════════════════════════════════════════════════════════════════════

-- select cron.schedule(
--   'nomad-push-daily',
--   '0 15 * * *',
--   $$ select net.http_post(
--        url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/push-dispatch?mode=daily',
--        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', '<PUSH_DISPATCH_SECRET>'),
--        body    := '{}'::jsonb
--      ) $$
-- );


-- ════════════════════════════════════════════════════════════════════════════
-- REVERTIR (si se decide no usar push)
-- ════════════════════════════════════════════════════════════════════════════
-- select cron.unschedule('nomad-push-daily');
-- drop trigger if exists nomad_push_trip_services on public.trip_services;
-- drop trigger if exists nomad_push_client_payments on public.client_payments;
-- drop table if exists public.push_log;
-- drop table if exists public.push_devices;
