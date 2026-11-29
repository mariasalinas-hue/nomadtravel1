# Notificaciones push — Nomad App

Estado: **código listo y probado en simulación; nada desplegado ni aplicado a Supabase.**
Activarlas requiere tu autorización y tu cuenta de Apple Developer.

## Qué avisos recibe cada agente
| Categoría | Cuándo | Ejemplo |
|---|---|---|
| Pagos a proveedores | 3 días antes y el día que vence `payment_due_date` (no pagados ni cancelados) | "Pago a proveedor en 3 días — Belmond Caruso · Ana · $9,800" |
| Salidas de clientes | 2 días antes del `start_date` del viaje vendido | "Ana sale en 2 días ✈️" |
| Pagos de clientes | Cobro del plan que vence mañana · pago de cliente confirmado | "Mañana vence un pago del cliente — $4,000 pendiente" |
| Comisiones | Admin confirma (`commission_paid`) o paga (`paid_to_agent`) una comisión | "Comisión confirmada — Belmond Caruso (Ana)" |
| Recordatorios de viaje | El día que se activa una etapa del checklist (mismas reglas que el CRM) | "Pendientes: Ana — Enviar itinerario final" |

- Cada agente recibe **solo** avisos de sus viajes (`sold_trips.created_by`), igual que en el CRM.
- Cada categoría se puede apagar en **Más → Configuración → Notificaciones**. Ahí también hay un botón para mandar una notificación de prueba.
- Al tocar una notificación, la app abre el viaje o la pantalla correspondiente.
- El resumen diario corre a las **9:00 (hora de CDMX)**. Nunca repite un aviso, aunque el proceso corra dos veces.

## Arquitectura
```
App (iPhone) ──token APNs + sesión Clerk──▶ push-register ──▶ push_devices
                                                    (verifica Clerk; el correo sale del token)

CRM / app cambian datos ──webhook──▶ push-dispatch?mode=event ─┐
pg_cron 9:00 CDMX ─────────────────▶ push-dispatch?mode=daily ─┴▶ APNs (Apple) ──▶ iPhone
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
   - Ejecutar `mobile/supabase/proposals/001_push_notifications.sql` (crea 2 tablas nuevas; no modifica las existentes).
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
