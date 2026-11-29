# CLAUDE.md — Nomad App (móvil)

Instrucciones permanentes para trabajar en la app móvil de Nomad Travel Society.
Complementan el `CLAUDE.md` de la raíz (arquitectura del CRM).

## Reglas obligatorias
- **Rama base: `nomad-mobile-app`.** Verifica la rama activa (`git branch --show-current`) antes de modificar nada.
  Ramas de trabajo deben partir de `nomad-mobile-app` y sus PR deben apuntar a `nomad-mobile-app`, **nunca a `main`**.
- **No modificar, hacer push ni merge a `main`.** No afectar el CRM de escritorio ni su despliegue en Vercel.
- **No editar archivos de `src/`** desde esta rama. Si la app necesita un cambio en el CRM, proponerlo como PR separado y pedir autorización.
  Excepciones permitidas: agregar scripts/dependencias en `package.json` y la sección "Nomad App" del `CLAUDE.md` raíz.
- **No modificar Supabase** (tablas, columnas, funciones, políticas, buckets) ni la configuración de Clerk sin autorización explícita de la dueña del proyecto.
- **Decisión (dueña del proyecto): NO hay staging.** La app se conecta al mismo Supabase y Clerk del CRM.
  Con datos reales la app es **solo lectura por defecto** (`mobile/src/data/readOnlySupabase.js`); solo
  `VITE_MOBILE_READONLY=false` habilita escrituras (fase 2, con autorización). Ver `docs/CONEXION-CRM.md`.
- **Nunca** correr pruebas automatizadas que escriban en producción. Para verificar el candado: `npm run mobile:check-readonly`
  (usa una URL falsa interceptada, nunca la base real).
- **Nunca** poner `SUPABASE_SERVICE_ROLE_KEY` ni secretos en la app (todo lo `VITE_*` termina en el bundle).
- No publicar, desplegar, crear cuentas ni generar gastos sin autorización.
- Mantener las reglas de negocio del CRM: mismos campos, mismos cálculos, mismos estatus. No eliminar campos obligatorios.
- Commits organizados por funcionalidad, en español. Documentar cambios relevantes en `mobile/docs/`.
- Fuera del alcance de v1 (no desarrollar): captura con IA, escaneo de documentos, dictado, importación de correos,
  automatizaciones nuevas, Face ID, offline avanzado, Android, módulos administrativos/financieros internos.
- Push notifications SÍ están en alcance (aprobadas): ver `docs/PUSH.md`. Las edge functions viven en `mobile/supabase/functions`
  y los cambios de base de datos son PROPUESTAS en `mobile/supabase/proposals/` (no se aplican sin autorización).

## Comandos
- `npm run mobile:dev` — app en modo demo (datos ficticios) en http://localhost:5174
- `npm run mobile:build:demo` — build con datos ficticios (preview)
- `npm run mobile:build` — build con Supabase/Clerk según `.env` (usar llaves de **staging**)
- `npm run mobile:lint` — lint de la app
- `npm run mobile:sync-shared` — regenera catálogos del Corsario desde `src/components/soldtrips/ServiceForm.jsx`
- `npm run mobile:ios:sync` — build + `cap sync ios`
- Verificación de no-regresión del CRM: `npm run build` debe seguir compilando.

## Arquitectura
- Build independiente: `mobile/vite.config.js` + `mobile/index.html` → `mobile/dist` → Capacitor (`mobile/ios`).
- Alias: `@/…` = código del CRM (`/src`), `@m/…` = código móvil (`/mobile/src`).
- Alias especiales (ver `vite.config.js`):
  - `@/contexts/SpoofContext` → `dev/noSpoof.jsx` (sin suplantación en móvil).
  - `@/Layout` → `dev/layoutShim.jsx` (siempre vista de agente).
  - `@/api/base44Client` → stub (Base44 no se usa).
  - Solo en modo demo: `@/api/supabaseClient` → `data/mockSupabase.js` y `@clerk/clerk-react` → `dev/clerkMock.jsx`.
- Datos: siempre vía `supabaseAPI.entities` o los hooks de `data/queries.js` (filtrados por la agente).
  Reutilizar hooks del CRM cuando existan (`useTripData`, `useTripMutations`, …).
- Lógica de negocio que en el CRM vive dentro de componentes está replicada en `src/shared/logic/*`
  con referencia al archivo/línea de origen. Si cambias el origen en el CRM, actualiza la copia (ver `docs/SINCRONIZACION.md`).
- `src/shared/corsario/serviceCatalogs.generated.js` es generado: no editar a mano.

## Diseño
- Marca: Nomad Travel Society · verde `#2E442A` (`nomad`) · Montserrat (`@fontsource-variable/montserrat`).
- Componentes en `src/components/ui.jsx` (Screen, List/Row, Card, Stat, Sheet, campos). Usarlos en lugar de crear estilos sueltos.
- iPhone: tab bar inferior (Inicio, Clientes, Viajes, Agenda, Más) + botón flotante "Nueva reserva".
  iPad (≥768px): barra lateral; ≥1024px vista dividida lista/detalle (`SplitView`).
- Áreas táctiles ≥ 44px, inputs a 16px (evita zoom en iOS), respetar `env(safe-area-inset-*)`.
- Flujos de captura (`/nuevo`, `/nueva`, `/editar`) van a pantalla completa con botón fijo abajo.
- El logo actual es provisional (monograma); el oficial no está en el repo.

## Documentación
`docs/AUDITORIA.md` (diagnóstico, riesgos, costos) · `docs/SINCRONIZACION.md` · `docs/TESTFLIGHT.md` · `docs/PREVIEW.md` · `docs/PUSH.md`
