# Sincronizar mejoras del CRM (`main`) con Nomad App

El CRM de escritorio se sigue desarrollando en `main`. La app vive en `nomad-mobile-app`.
Este documento explica cómo traer esas mejoras sin conflictos.

## Principios
1. **Todo lo móvil vive en `mobile/`.** No se editan archivos de `src/` desde la rama móvil.
2. Archivos compartidos tocados (solo agregados, conflictos triviales):
   - `package.json` → scripts `mobile:*` y dependencias `@capacitor/*`, `@fontsource-variable/montserrat`.
   - `package-lock.json` → consecuencia de lo anterior.
   - `CLAUDE.md` → sección final "Nomad App (móvil)".
3. Si la app necesita un cambio en `src/` (p. ej. exportar una función), se hace **como PR separado hacia `main`** con tu aprobación, y luego se trae con merge.
4. El flujo es siempre `main → nomad-mobile-app` (merge). Nunca push ni merge a `main` desde aquí.

## Procedimiento (cada vez que quieras traer mejoras del CRM)
```bash
git checkout nomad-mobile-app
git fetch origin main
git merge origin/main            # conflictos esperables: solo package.json / package-lock.json
npm install                      # si cambió el lock: npm install regenera
npm run mobile:sync-shared       # regenera catálogos del Corsario
npm run mobile:lint
npm run mobile:build:demo        # debe compilar
npm run build                    # el CRM de escritorio también debe compilar
```
Si `package-lock.json` choca: aceptar la versión de `main` y correr `npm install` (vuelve a agregar las dependencias móviles).

## Qué se hereda automáticamente (import directo)
| Del CRM | Uso en la app |
|---|---|
| `src/api/supabaseClient.js` | toda la capa de datos |
| `src/components/utils/soldTripRecalculations.jsx`, `serviceCost.js` | totales del viaje al guardar |
| `src/pages/SoldTripDetail/hooks/*` | detalle de viaje vendido y guardado de servicios |
| `src/pages/SoldTripDetail/constants/serviceConstants.js` | íconos/estatus |
| `src/hooks/useServiceDropdownOptions.js`, `useEnsureAgentProfile.js` | catálogos administrables, auto-alta |
| `src/components/utils/reminderTemplate.js`, `dateHelpers.jsx` | recordatorios, fechas |
| `src/config/paymentMethods.js`, `src/lib/countries.js` | catálogos |
| `src/components/statistics/*Chart.jsx` (5) | estadísticas |
| `src/pages/AskCrm.jsx` | Ask CRM |

⚠️ Si en `main` se **renombra o mueve** alguno de estos archivos, el build móvil fallará en el merge (es bueno: avisa).

## Lógica replicada (revisar a mano tras cada merge)
Estas reglas viven *dentro de componentes* en el CRM y no se pueden importar; se copiaron 1:1:

| Archivo móvil | Origen en el CRM | Qué vigilar |
|---|---|---|
| `shared/logic/commissions.js` | `src/pages/Commissions.jsx` (`splitFor`, `bucketOf`, `tripFinancials`, totales, `TIERS`) | cambios de % Montecito, etapas, niveles |
| `shared/logic/dashboard.js` | `src/pages/Dashboard.jsx`, `components/dashboard/UpcomingPayments.jsx` | fórmulas de saldo y periodos |
| `shared/logic/services.js` | `src/components/soldtrips/ServiceForm.jsx` (`handleSubmit`) | payload, validaciones y nombre del servicio. **Diferencia intencional:** el fee YTC se eliminó en la app (ver `PENDIENTES-CRM.md`) |
| `shared/logic/trips.js` | `src/pages/Trips.jsx`, `components/trips/TripForm.jsx` | etapas, creación de SoldTrip |
| `features/reservations/serviceSchema.js` | `ServiceForm.jsx` (campos por tipo) | campos nuevos por tipo de servicio |

Comando útil para ver si cambiaron esos orígenes desde el último merge:
```bash
git diff <último-merge>..origin/main --stat -- src/pages/Commissions.jsx src/pages/Dashboard.jsx \
  src/components/soldtrips/ServiceForm.jsx src/pages/Trips.jsx src/components/trips/TripForm.jsx
```

## Mejora recomendada (elimina la replicación)
Mover esas funciones a `src/shared/` (módulos puros) en `main` y que **ambas** apps las importen.
Es un refactor pequeño del CRM, sin cambio de comportamiento; se propone como PR aparte con tu aprobación.
