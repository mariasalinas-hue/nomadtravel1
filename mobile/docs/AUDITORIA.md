# Nomad App — Auditoría del CRM y plan de la app móvil

> Fecha: 29 nov 2026 · Rama base: `nomad-mobile-app` · Alcance: lectura completa del repo `nomadtravel1`.
> No se modificó el CRM de escritorio, Supabase, Clerk ni Vercel.

---

## 1. Diagnóstico de la arquitectura actual

| Capa | Hoy | Comentario para móvil |
|---|---|---|
| Frontend | React 18 + Vite 6 + Tailwind 3 + shadcn/ui | 100% compatible con Capacitor (es una SPA). |
| Ruteo | `react-router` v6, registro en `pages.config.js` | Reutilizable; la app móvil tiene su propio árbol de rutas. |
| Datos | Supabase con **anon key**; wrapper `supabaseAPI.entities.*` | Se reutiliza tal cual. |
| Identidad | Clerk (`@clerk/clerk-react` vía dependencia transitiva de `@clerk/nextjs`) | Mismas cuentas. Ver riesgos Capacitor. |
| Permisos | Filtro en el navegador por `created_by = email`; admins por lista de correos (`adminEmails.js`) | **No hay seguridad en backend** (ver §6). |
| Lógica de negocio | Repartida: funciones puras (`serviceCost.js`, `soldTripRecalculations.jsx`, hooks de `SoldTripDetail/`) + lógica dentro de componentes (`Commissions.jsx`, `Dashboard.jsx`, `ServiceForm.jsx`) | Lo puro se importa directo; lo que vive dentro de componentes se replicó fielmente en `mobile/src/shared/logic`. |
| IA | `askCrm` (edge function Supabase → OpenAI) y tipo de cambio con Base44 `InvokeLLM` | Ask CRM se reutiliza tal cual. Base44 no se usa en móvil. |
| Backend | Edge functions de Supabase (`askCrm`, `extractServiceData`, `import*`) + funciones Base44 legadas | Sin cambios. |
| Deploy | Vercel (`npm run build` → `dist/`) | La app móvil compila a `mobile/dist`, no toca Vercel. |

### Base44 que sigue vivo
- `Layout.jsx`: tipo de cambio BBVA con `InvokeLLM` (cada carga).
- `NavigationTracker.jsx`: `appLogs.logUserInApp`.
- `PageNotFound.jsx`: `base44.auth.me()`.
- Código roto (usa `base44` sin importarlo): `QuickPaymentDialog.jsx:180`, `suppliers/DocumentForm.jsx:47`, `DateAudit.jsx:28,47`.
- `app-params.js` acepta `?server_url=` / `?access_token=` por URL (riesgo, §6).

**En la app móvil Base44 está desconectado** (alias a un stub inofensivo).

---

## 2. ¿Cuánto código se reutiliza? (y cómo lo medí)

Medido sobre el código que realmente corre en la app (imports reales del bundle):

| Origen | Líneas | Qué es |
|---|---:|---|
| Código del CRM importado **sin cambios** | ~3,180 | `supabaseAPI`, recalculos de totales, `serviceCost`, hooks `useTripData/useTripMetrics/useTripMutations`, catálogos de dropdowns, métodos de pago, plantillas de recordatorios, países, 5 gráficas de estadísticas, página Ask CRM, auto-alta de agente |
| Catálogos del Corsario **sincronizados automáticamente** | 287 | Aerolíneas, cadenas, sub-marcas, navieras, consolidadores, monedas… extraídos de `ServiceForm.jsx` por script |
| Lógica **replicada 1:1** (vivía dentro de componentes) | 451 | Reparto de comisiones, etapas, saldos del dashboard, payload de servicios, reglas de viajes |
| UI móvil **nueva** | ~4,800 | Pantallas, navegación, kit de diseño |

- **Lógica de negocio, cálculos y acceso a datos: ~90% reutilizado** (lo único replicado es lo que el CRM tiene "encerrado" dentro de componentes).
- **Infraestructura (base de datos, cuentas, funciones, IA): 100% reutilizada.**
- **Interfaz: ~10–15% reutilizada.** Es intencional: la UI del CRM son tablas anchas y diálogos de escritorio; reusarla daría "una web comprimida", justo lo que no quieres.
- **Total del código que corre en la app: ≈45% viene del CRM.**

---

## 3. Plan de implementación

| Etapa | Estado | Entregables |
|---|---|---|
| 1. Auditoría | ✅ | Este documento |
| 2. Diseño y estructura | ✅ | Build separado, sistema de diseño, navegación iPhone/iPad, dashboard |
| 3. Módulos | ✅ v1 funcional en modo demo | Clientes, viajes en proceso/vendidos, **captura de reservaciones**, agenda, comisiones, estadísticas, proveedores, credenciales, tareas, Ask CRM, ajustes |
| 4. Capacitor | ✅ base | Proyecto iOS (SPM), nombre "Nomad App", ícono y splash provisionales |
| 5. Pruebas | 🟡 parcial | Probado en Chromium con tamaños iPhone 14 y iPad Pro 11 en modo demo. Falta: probar contra un Supabase de pruebas y en dispositivo real |
| 6. TestFlight | ⏳ requiere tus cuentas | Ver `TESTFLIGHT.md` |

**Siguientes pasos (en orden):**
1. Que autorices y crees el **ambiente de pruebas** (proyecto Supabase de staging + instancia *development* de Clerk). Ver §8.
2. Conectar la app a ese ambiente y probar escrituras reales (sin tocar producción).
3. Spike de **Clerk dentro de Capacitor** en un iPhone real (§6, riesgo #1).
4. Configurar compilación iOS en la nube y subir la primera build a TestFlight.
5. Pulido con tus agentes (2–3 rondas de feedback).
6. Antes de producción: plan de seguridad (RLS) aprobado por ti.

---

## 4. Estructura de carpetas

```
nomadtravel1/
├── src/                      ← CRM de escritorio (sin cambios)
├── mobile/                   ← TODO lo de la app vive aquí
│   ├── CLAUDE.md             ← reglas permanentes del proyecto móvil
│   ├── index.html            ← entrada de la app (independiente de /index.html)
│   ├── vite.config.js        ← build propio; alias "@/" → /src del CRM
│   ├── tailwind.config.cjs   ← tema Nomad (Montserrat, #2E442A)
│   ├── capacitor.config.json ← appId mx.nomadtravel.app, "Nomad App"
│   ├── package.json          ← mínimo (Capacitor lo exige); deps en la raíz
│   ├── ios/                  ← proyecto Xcode generado por Capacitor
│   ├── resources/            ← ícono 1024 y splash 2732 fuente
│   ├── public/               ← íconos web, manifest
│   ├── scripts/
│   │   ├── sync-shared.mjs        ← sincroniza catálogos desde ServiceForm.jsx
│   │   └── make-brand-assets.cjs  ← genera ícono/splash
│   ├── docs/                 ← AUDITORIA, SINCRONIZACION, TESTFLIGHT, PREVIEW
│   └── src/
│       ├── app/              ← App (rutas, auth gate) y AppShell (tab bar / sidebar)
│       ├── components/       ← kit UI móvil (ui.jsx, Pickers, SplitView, Brand)
│       ├── screens/          ← pantallas (clients/, trips/, more/, Home, Agenda, Ask, Login)
│       ├── features/reservations/ ← captura de reservaciones (asistente + esquema de campos)
│       ├── shared/
│       │   ├── corsario/     ← catálogos generados (no editar a mano)
│       │   └── logic/        ← lógica replicada del CRM (comisiones, dashboard, servicios, viajes)
│       ├── data/             ← queries de agente, doble de Supabase y datos ficticios (demo)
│       ├── dev/              ← dobles: Clerk demo, sin suplantación, stub Base44
│       └── lib/              ← plataforma (Capacitor), formato, borradores, conexión
└── package.json              ← scripts mobile:* agregados (los del CRM intactos)
```

---

## 5. Estrategia de sincronización con `main`

Ver `SINCRONIZACION.md`. Resumen:
- **Aislamiento físico**: todo lo nuevo está en `mobile/`. Los únicos archivos compartidos tocados son `package.json`/`package-lock.json` (solo líneas agregadas) y una sección al final de `CLAUDE.md`.
- **Reutilización por import**: cuando el CRM mejora `supabaseAPI`, recalculos, hooks de SoldTripDetail, catálogos o gráficas, la app lo hereda al hacer merge.
- **Catálogos del Corsario**: `npm run mobile:sync-shared` los regenera desde `ServiceForm.jsx`.
- **Lógica replicada** (`mobile/src/shared/logic/*`): cada función indica archivo y línea de origen; el doc lista qué revisar tras cada merge.
- Merge **de `main` hacia `nomad-mobile-app`** (nunca al revés hasta que decidas publicar).

---

## 6. Riesgos e incompatibilidades

### 🔴 Seguridad del CRM actual (afecta a ambos; NO modifiqué nada)

1. **La base de datos está abierta para cualquiera con la anon key.** La anon key va dentro del JavaScript público del CRM (y iría dentro de la app). No hay integración Clerk→Supabase, y las migraciones desactivan RLS o ponen políticas `USING (true)`. El "cada agente ve solo lo suyo" es solo un filtro del navegador. Cualquiera con la llave puede leer, modificar o borrar todo.
   - **Propuesta:** activar la integración *third-party auth* de Clerk en Supabase (el cliente manda el JWT de Clerk), y crear políticas RLS por `auth.jwt()->>'email'` (agente = sus filas; admin = todo, vía claim de rol en Clerk). Se hace primero en staging, tabla por tabla, con pruebas. Requiere tu autorización.
2. **Contraseñas de proveedores en texto plano** (`credentials.password`, `personal_credentials.password`) y `PersonalCredentials` descarga las de todos y filtra en el navegador.
   - **Propuesta:** cifrar con Supabase Vault/pgsodium o servirlas solo desde una edge function que valide el JWT; la app nunca las guarda en el dispositivo (ya implementado así).
3. **Pasaportes y comprobantes en buckets públicos** (`documents`, `client-payments`, `supplier-payments`), con URLs permanentes.
   - **Propuesta:** buckets privados + URLs firmadas de corta duración.
4. **`askCrm` sin autenticación** (CORS `*`): cualquiera puede gastar tu saldo de OpenAI. **Propuesta:** validar el JWT de Clerk en la función.
5. Formulario público de cliente puede sobrescribir clientes por correo; Base44 acepta `?server_url=` por URL; `adminEmails.js` decide admin en el navegador.

Mitigaciones ya incluidas en la app (no sustituyen al backend): sin suplantación de usuarios, sin herramientas admin, consultas filtradas por agente en el servidor (`filter IN`), verificación de dueña en el detalle de viaje, contraseñas solo en memoria con ocultado automático y limpieza del portapapeles.

### 🟠 Clerk + Capacitor (riesgo técnico #1)
- La app en iOS corre en `capacitor://localhost`. Clerk producción usa cookies de su dominio; dentro de WKWebView pueden bloquearse.
- **Login con Google no funciona dentro de WKWebView** (Google lo prohíbe); requiere flujo con navegador del sistema + deep link.
- Correo/contraseña y código por correo deberían funcionar, pero hay que validarlo en dispositivo.
- **Plan:** spike de 1–2 días en iPhone real con la instancia *development* de Clerk. Opciones si falla: (a) agregar `capacitor://localhost` a orígenes permitidos de Clerk, (b) modo de tokens sin cookies, (c) cargar la app desde un subdominio propio HTTPS. Cualquier cambio en el Clerk de producción requiere tu autorización.

### 🟡 Inconsistencias de negocio encontradas en el CRM (para tu decisión)
1. **Vuelo + Montecito**: el CRM dice "Montecito fuerza YTC" pero al crear un vuelo nuevo con Montecito por defecto, el consolidador queda vacío (no se cobra el fee YTC de $5/pax) a menos que cambies de agencia y regreses. **La app replica el comportamiento actual del CRM** (no asigna YTC por default) hasta que se decida. ¿Cuál es la correcta?
2. El Dashboard calcula "comisiones netas pendientes" con 50% fijo, mientras Mis Comisiones usa el % real de la agente.
3. "Neto" se decide distinto en recalculos (por pago a proveedor) y en métricas del viaje (por el servicio).
4. Dashboard decide admin por `publicMetadata.role`; el resto por lista de correos.
5. No existe campo de **fecha de cancelación** (pedido en Tareas) — propuesta: `trip_services.metadata.cancellation_deadline` (no requiere migración porque `metadata` es JSON, pero sí tu visto bueno).
6. La tabla `tasks` existe pero el CRM no la usa; la app la usa con columnas comunes (`title, description, due_date, priority, completed, created_by`). Hay que confirmar su esquema real en staging.

### Otros
- `@clerk/clerk-react` no está declarado en `package.json` (llega como dependencia de `@clerk/nextjs`). Funciona, pero conviene declararlo.
- Conversión automática de moneda: el CRM usa `api.exchangerate-api.com` (+1%). En la app v1 se captura el USD manualmente (no dependemos de un servicio externo sin acuerdo).
- Reglas de App Store (4.2 "funcionalidad mínima"): para distribución interna por TestFlight no aplica; para publicarla en App Store conviene distribución privada (Apple Business Manager / Custom App).

---

## 7. Tiempo estimado

| Bloque | Estimado |
|---|---|
| Ya hecho (auditoría, estructura, 12 módulos en demo, Capacitor base) | — |
| Ambiente de pruebas conectado + pruebas reales de escritura | 2–3 días |
| Spike Clerk en iPhone + ajustes de auth | 2–4 días |
| Build en la nube + primera build en TestFlight | 1–2 días (después de tener cuenta Apple) |
| Pulido con feedback de agentes (2–3 rondas) | 1–2 semanas |
| Seguridad backend (RLS, credenciales, buckets) — recomendado antes de producción | 1–2 semanas, en staging primero |
| **Total a v1 en manos de agentes (TestFlight)** | **≈ 3–5 semanas** de calendario, según tiempos de aprobación de Apple y tus revisiones |

---

## 8. Costos y servicios externos

| Servicio | Para qué | Costo aprox. |
|---|---|---|
| **Apple Developer Program** (cuenta de organización, requiere D-U-N-S de la empresa) | TestFlight / App Store | **USD 99/año** |
| Compilación iOS en la nube — **Ionic Appflow**, **Codemagic** o **GitHub Actions (macOS)** | Compilar sin Mac | Codemagic: plan gratuito con minutos de macOS al mes (suficiente para builds de prueba); GitHub Actions macOS: cobro por minuto tras la cuota incluida; Appflow: planes de pago más caros (no lo recomiendo). Verificar precios vigentes antes de contratar |
| Supabase **staging** (proyecto separado) | Ambiente de pruebas aislado | Gratis (plan Free) o USD 25/mes si requieres más |
| Clerk **instancia development** | Usuarios de prueba | Gratis (ya viene con tu app de Clerk) |
| Preview web protegido — Cloudflare Pages + Access | Ver la app desde tu iPhone sin publicar | **Gratis** (hasta 50 usuarios) |
| Notificaciones push (APNs directo, sin Firebase) | Avisos de pagos, salidas, comisiones | **Gratis** (ver `PUSH.md`) |
| Mac | — | No necesaria si usamos compilación en la nube |

**Recomendación:** Codemagic (plan gratuito) o GitHub Actions + `fastlane` para compilar y subir a TestFlight, Cloudflare Pages + Access para el preview.
