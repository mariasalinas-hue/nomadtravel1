# Notificaciones push — Nomad App

Estado: **código listo y probado en simulación.** Cambios en Supabase **autorizados para el ambiente de pruebas (staging)**, pendientes de acceso. Producción requiere una nueva autorización. Falta la cuenta de Apple Developer.

## Qué avisos recibe cada agente
| Categoría | Cuándo | Ejemplo |
|---|---|---|
| Salidas de clientes | **1 mes, 15 días, 1 semana y 2 días** antes del viaje | "Falta 1 mes para el viaje de Ana — revisa pagos, pasaportes y visas" |
| Pagos a proveedores | 3 días antes y el día que vence `payment_due_date` (no pagados ni cancelados) | "Pago a proveedor en 3 días — Belmond · Ana · $9,800" |
| Pagos de clientes | Cobro del plan que vence mañana · pago de cliente confirmado | "Mañana vence un pago del cliente — $4,000 pendiente" |
| Comisiones | 1) al día siguiente de terminar el viaje: comisiones por cobrar (y otra vez a los 30 días si siguen sin reportarse) · 2) **llegó a la agencia** (admin confirma) · 3) **pagada** a la agente | "Tu comisión llegó a la agencia 🎉" |
| Recordatorios de viaje | El día que se activa una etapa del checklist (mismas reglas que el CRM) | "Pendientes: Ana — Enviar itinerario final" |
| Eventos del equipo | Invitación al momento · recordatorios a quienes **aceptaron** (las horas que elija quien organiza: 2 semanas, 1 semana, 3 días, 1 día, 4 h, 2 h) · "¿Vas?" 1 día antes a quien no ha respondido · aviso a quien organiza cuando alguien acepta · aviso si se cancela | "Comida de equipo · mañana — vie 5 dic, 14:00 · Rosetta" |

- Cada agente recibe **solo** avisos de sus viajes (`sold_trips.created_by`), igual que en el CRM.
- Cada categoría se puede apagar en **Más → Configuración → Notificaciones**. Ahí también hay un botón para mandar una notificación de prueba.
- Al tocar una notificación, la app abre el viaje, las comisiones o los eventos.
- Horarios:
  - El resumen diario corre a las **9:00 (hora de CDMX)**.
  - Los recordatorios de eventos se revisan **cada hora**.
  - Nunca se repite un aviso.

### Eventos del equipo (nuevo)
- Cualquier agente crea un evento desde **Más → Eventos del equipo**: qué es, fecha y hora, lugar, a quién invita y cuándo recordar.
- Las invitadas responden "Voy" o "No puedo". Los eventos aceptados aparecen en su **Agenda**.
- Tablas nuevas `team_events` y `team_event_invites` (`proposals/002_team_events.sql`). Se usan solo a través de la función `team-events`, que exige la sesión de Clerk.

## Arquitectura
```
App (iPhone) ──sesión Clerk──▶ team-events ──▶ team_events / team_event_invites (+ push de invitación)
App (iPhone) ──token APNs + sesión Clerk──▶ push-register ──▶ push_devices
                                                    (verifica Clerk; el correo sale del token)

CRM / app cambian datos ──webhook──▶ push-dispatch?mode=event ─┐
pg_cron 9:00 CDMX ─────────────────▶ push-dispatch?mode=daily ─┤
pg_cron cada hora ─────────────────▶ push-dispatch?mode=hourly ┴▶ APNs (Apple) ──▶ iPhone
                                         └▶ push_log (anti-duplicados)
```
- Archivos:
  - `mobile/supabase/functions/push-register`
  - `mobile/supabase/functions/push-dispatch`
  - `mobile/supabase/functions/_shared/*`
  - App: `mobile/src/lib/push.jsx`, `screens/more/NotificationsSection.jsx`
  - iOS: `AppDelegate.swift` y `App.entitlements` (capacidad Push)
- Envío **directo a Apple (APNs)**, sin Firebase ni servicios de terceros. **Costo: $0.**
- **Seguridad:**
  - Las tablas nuevas tienen RLS activado y ninguna política, así que la llave pública (anon) no puede leerlas ni escribirlas. Solo las usan las funciones del servidor.
  - El registro exige la sesión de Clerk; una agente no puede registrar avisos a nombre de otra.
  - El despachador exige un secreto compartido.

## Lo que se necesita (en orden)
1. **Apple Developer** (la misma cuenta de TestFlight):
   - developer.apple.com → Certificates, IDs & Profiles → Identifiers → `mx.nomadtravel.app` → activar **Push Notifications**.
   - Keys → **+** → marcar *Apple Push Notifications service (APNs)* → descargar `AuthKey_XXXXXX.p8` (solo se puede descargar una vez).
   - Anotar el **Key ID** y el **Team ID**.
2. **Supabase de staging** (con tu autorización):
   - Ejecutar `001_push_notifications.sql` y `002_team_events.sql` de `mobile/supabase/proposals/` (crean 4 tablas nuevas; no modifican las existentes).
   - Secretos:
     ```
     supabase secrets set --project-ref <STAGING> \
       APNS_TEAM_ID=... APNS_KEY_ID=... APNS_KEY_P8="$(cat AuthKey_XXXX.p8)" \
       CLERK_ISSUER=https://<tu-instancia>.clerk.accounts.dev CLERK_SECRET_KEY=sk_test_... \
       PUSH_DISPATCH_SECRET=<cadena-aleatoria-larga>
     ```
   - Desplegar (desde `mobile/`):
     ```
     supabase functions deploy push-register --project-ref <STAGING> --no-verify-jwt
     supabase functions deploy push-dispatch --project-ref <STAGING> --no-verify-jwt
     supabase functions deploy team-events   --project-ref <STAGING> --no-verify-jwt
     ```
     (`--no-verify-jwt` porque la sesión es de Clerk y se verifica dentro de la función.)
   - Activar los disparadores y el cron: son las secciones comentadas del mismo SQL.
3. **Build de la app** con `VITE_MOBILE_DATA=supabase` y las llaves de staging. Instalarla por TestFlight → Configuración → Activar notificaciones → "Enviar notificación de prueba".
4. Probar 1–2 semanas en staging. Después se repite en producción, **solo con tu autorización**.

## Decisiones y límites
- **Pantalla bloqueada:** los avisos muestran nombre del cliente y montos. Si prefieres más privacidad, se pueden mandar genéricos (por ejemplo "Tienes un pago por vencer") sin cambiar nada más.
- Los disparadores en `trip_services` y `client_payments` solo **leen** el cambio y llaman a la función; no modifican datos del CRM. Aun así, son un cambio en la base y requieren tu visto bueno.
- Si Apple rechaza un envío, ese aviso no se reintenta (queda registrado en `push_log`). Los tokens inválidos, por ejemplo de una app desinstalada, se desactivan solos.
- **Android y web push:** fuera de alcance (v1 es solo iOS).
