# Conexión de Nomad App al CRM real (Supabase + Clerk de producción)

Decisión: **no** se crea otro proyecto de Supabase ni se duplica la base de datos. La app usa
el mismo Supabase y el mismo Clerk que el CRM de escritorio.

## Fase 1 — Solo lectura (actual)
Con datos reales, la app arranca **en solo lectura por defecto**. Para permitir escrituras hay que poner
`VITE_MOBILE_READONLY=false` de forma explícita; eso corresponde a la fase 2 y requiere autorización.

Protecciones (dos capas):
1. **Interfaz:**
   - Sin botón "Nueva reserva" ni accesos de crear o editar.
   - Los formularios muestran un aviso de solo lectura.
   - Una franja "Solo lectura · datos reales del CRM" visible en todo momento.
2. **Datos** (`mobile/src/data/readOnlySupabase.js`), cualquier escritura se rechaza dentro del teléfono antes de salir a la red:
   - `create`, `update`, `delete`, `bulkCreate`, `hardDelete`.
   - Subida y borrado de archivos.
   - `insert`, `update`, `upsert` y `delete` directos, y `rpc`.
   - Funciones del servidor, excepto `askCrm`, que ya existe y no escribe en la base.
3. Se apaga el **alta automática de agente** (`useEnsureAgentProfile`), que crea la ficha en `users` al iniciar sesión.
4. Push y eventos del equipo quedan ocultos: no existe esa infraestructura en producción.

Verificación automática (`mobile/scripts/readonly-check.mjs`, sin tocar producción: cliente real de Supabase
apuntando a una URL falsa interceptada):
- 18 pantallas recorridas sin errores.
- 9 tipos de escritura intentados directamente, **9 bloqueados**.
- **0** escrituras llegaron a la red.

## Compatibilidad verificada
### Consultas (mismas tablas y filtros que el CRM)
| Tabla | Filtro | Igual que en el CRM |
|---|---|---|
| clients, trips, sold_trips | `created_by = correo` + `is_deleted = false` | Clients.jsx, Trips.jsx, SoldTrips.jsx, Dashboard.jsx |
| trip_services, client_payments, supplier_payments, client_payment_plan, trip_reminders | `sold_trip_id in (mis viajes)` | El CRM descarga la tabla completa y filtra en el navegador; la app pide solo lo de la agente, en bloques de 100 |
| sold_trips (detalle), trip_notes, trip_document_files | por id / `sold_trip_id` | `useTripData` del CRM (el mismo código) |
| users | `email = correo` | Commissions.jsx (% de comisión) |
| travel_documents | `client_id` | ClientDetail.jsx |
| suppliers, supplier_contacts, credentials | lista completa / `supplier_id` | Suppliers.jsx, Credentials.jsx |
| tasks | `created_by` | La tabla existe en el CRM, pero el CRM no la usa: si su estructura difiere, la pantalla de Tareas solo omite esa sección |

Todos los cálculos (ventas, comisiones, saldos, recordatorios) usan el código o las reglas del CRM.

### Autenticación (Clerk)
- **Las mismas cuentas** de Clerk y la misma identidad (correo principal) que el CRM.
- Una llave de Clerk de **producción** (`pk_live_…`) solo funciona en el dominio del CRM y sus subdominios. No funciona en `localhost`, en vistas previas de Vercel (`*.vercel.app`) ni en la vista previa de Claude.
- Una llave de **desarrollo** (`pk_test_…`) funciona en cualquier dominio.
- Para la app instalada en iOS (Capacitor) habrá que agregar `capacitor://localhost` como origen permitido en Clerk. Es un cambio de configuración de autenticación de producción: **se pedirá autorización** en su momento.

### Permisos
- Igual que en el CRM, cada agente ve solo lo suyo porque se filtra por `created_by`. La base no lo impide: está abierta para la llave pública (ver AUDITORIA §6). La app no empeora ni mejora esto.
- La app no tiene suplantación ni vista de administración. **Si entra una administradora, ve solo los registros creados con su propio correo.**
- Credenciales de proveedores: la app no las guarda en el dispositivo.

## Cómo abrirla con datos reales: `app.nomadtravelcrm.com` (autorizado)
- Mismo proyecto de Vercel del CRM (`nomadtravel1`, plan Hobby). Sin proyecto ni costo nuevo.
- Clerk es de producción (`pk_live_`): funciona en subdominios de `nomadtravelcrm.com` con las cuentas reales.
- Las variables `VITE_SUPABASE_*` y `VITE_CLERK_PUBLISHABLE_KEY` ya aplican a "Production and Preview", así que se reutilizan tal cual.
- `vercel.json` → `buildCommand: sh mobile/scripts/vercel-build.sh`, con **candado por rama**:
  - `nomad-mobile-app` y `claude/nomad-mobile-app*` → app móvil en **solo lectura** (forzado en el script).
  - Cualquier otra rama, **incluida `main`** → `npm run build`, el CRM exactamente igual que antes.
  - Verificado localmente: `main` y una rama sin nombre compilan el CRM; la rama de la app compila la app con el candado y sin datos demo.

### Pasos en Vercel (los hace la dueña del proyecto)
1. Vercel → proyecto **nomadtravel1** → **Settings → Domains → Add Domain**.
2. Escribir `app.nomadtravelcrm.com` → elegir el ambiente **Preview** → **Git Branch:** `claude/nomad-mobile-app-init-7cc358`.
   (Cuando el trabajo pase a la rama `nomad-mobile-app`, se cambia aquí la rama.)
3. Si Vercel pide un registro DNS: `CNAME app → cname.vercel-dns.com`. Si el dominio usa los nameservers de Vercel, se configura solo.
4. **Deployments**: esperar a que el último despliegue de esa rama diga **Ready**.
5. Abrir `https://app.nomadtravelcrm.com` en el iPhone. Si aparece un inicio de sesión de **Vercel**, es la protección de previews (normal): entrar con la cuenta de Vercel. Luego entra el de Clerk con la cuenta del CRM.

## Fase 2 — Escritura por fases (autorizadas 2a, 2b y 2c)
Permisos de escritura por fase (`VITE_MOBILE_WRITE_LEVEL`; en Vercel la fija `mobile/scripts/vercel-build.sh`).
La interfaz (`can()` en `lib/mode.jsx`) y la capa de datos (`WRITE_RULES` en `data/guardedSupabase.js`) usan la misma tabla.
Un `update` con campos fuera de la lista se rechaza.

| Fase | Escrituras permitidas | Estado |
|---|---|---|
| none | ninguna | — |
| 2a | `trip_reminders.completed` · `trip_services.paid_to_agency` y `paid_to_agency_date` (reporte de la agente, igual que Mis Comisiones) · `tasks` (crear, marcar `completed`) · `users` (crear la ficha de agente si no existe, igual que el CRM) | Validada |
| 2b | + `clients` (crear/editar) · `trips` (crear/editar, etapas, perdida) · `sold_trips` (solo crear, al vender) | Validada |
| **2c** | + `trip_services` crear/editar/cancelar, solo con los campos del payload de ServiceForm (**nunca** `paid_to_agent`, `commission_paid` ni `amount_paid_to_supplier`) · `sold_trips` solo `total_price` y `total_commission` (recálculo del CRM) | **Activa** |
| full | todo lo que hace el CRM | — |

Nunca permitido mientras no sea `full`: borrar, subir archivos, `insert/update` directos, `rpc`, y funciones del servidor salvo `askCrm`.

Equivalencia de la fase 2b con el CRM (verificada con clics reales sobre la URL falsa):
- **Crear cliente:** `POST clients` con los campos de `ClientForm` + `created_by` (y `companions`, el mismo campo que guarda `ClientDetail`).
- **"¡Se vendió!":** `POST sold_trips` con exactamente el `soldTripData` de `Trips.jsx` + `created_by`, y después `PATCH trips {stage}`. Mismo orden que el CRM.
- **Editar una cotización con varios clientes** (creada en el CRM) sin cambiar el cliente principal: se conservan todos.

Equivalencia de la fase 2c con el CRM (captura completa sobre la URL falsa):
- **Nueva reservación:** `POST trip_services` con las columnas exactas de `ServiceForm.handleSubmit` (service_type, service_name, sold_trip_id, price, commission, payment_type, notes, payment_date, start_date, end_date, metadata) + `created_by` de `useTripMutations`. Después, `PATCH sold_trips {total_price, total_commission}`, el recálculo de `updateSoldTripTotalsFromServices`.
- **Metadata:** los campos del tipo de servicio, `reservation_status: reservado`, `ytc_fee` y nada de campos base duplicados.
- **Cancelar servicio:** `PATCH trip_services {reservation_status, metadata}` y el mismo recálculo, que excluye los cancelados.
- **YTC:** el cargo de $5 por pasajero **se eliminó** por decisión de la dueña. El precio guardado es exactamente el capturado; el consolidador se sigue registrando. Pendiente de aplicarlo en el CRM de escritorio (`PENDIENTES-CRM.md`).

Verificación (`npm run mobile:check-readonly`, sin tocar producción):
- **Fase none:** 17/17 escrituras bloqueadas.
- **Fase 2a:** solo pasan las 5 permitidas con sus campos exactos, y las 12 no permitidas siguen bloqueadas (por ejemplo, reportar una comisión y cambiar el precio a la vez se bloquea).
- **Clics reales en fase 2a:**
  - Marcar un recordatorio envía solo `PATCH trip_reminders {completed}`.
  - Reportar una comisión envía solo `PATCH trip_services {paid_to_agency, paid_to_agency_date}`.

### Siguientes fases (2b, 2c)
Cambiar `VITE_MOBILE_READONLY=false` para esa rama. Las escrituras usan las mismas funciones del CRM:
- `useTripMutations` y `soldTripRecalculations` (recalcular totales).
- El payload de `ServiceForm`.
- El alta de cliente o viaje con los mismos campos.

Recomendado antes: probar con una cuenta de agente de prueba y revisar AUDITORIA §6 (seguridad).
