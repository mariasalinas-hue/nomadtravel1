# Nomad App

App para iPhone y iPad de Nomad Travel Society, construida con Capacitor sobre el CRM existente.
Misma base de datos, mismas cuentas y mismas reglas de negocio; interfaz diseñada para el celular.

## Empezar
```bash
npm install
npm run mobile:dev          # modo demo, datos ficticios → http://localhost:5174
```

## Modos de datos
| Modo | Cómo | Qué usa |
|---|---|---|
| Demo | `npm run mobile:dev` / `mobile:build:demo` | Datos ficticios en el dispositivo. Sin Supabase ni Clerk. |
| Conectado | `VITE_MOBILE_DATA=supabase npm run mobile:dev` o `mobile:build` | Variables `VITE_SUPABASE_*` y `VITE_CLERK_PUBLISHABLE_KEY` del `.env` → **usar staging** |

## Módulos v1
Inicio (dashboard) · Clientes · Viajes (en proceso / vendidos) · **Captura de reservaciones** · Agenda ·
Mis comisiones · Estadísticas · Proveedores · Credenciales · Tareas y recordatorios · Ask CRM · Configuración.

## iOS
```bash
npm run mobile:ios:sync     # build + copia a mobile/ios
npm run mobile:ios:open     # abre Xcode (solo en Mac)
```
Sin Mac: ver `docs/TESTFLIGHT.md` (compilación en la nube).

Ver `CLAUDE.md` (reglas) y `docs/` (auditoría, sincronización, preview, TestFlight).
