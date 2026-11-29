# Vista previa de Nomad App desde tu iPhone (sin App Store)

## Propuesta: Cloudflare Pages + Cloudflare Access (gratis)
- **Independiente:** proyecto nuevo, dominio propio de Cloudflare (p. ej. `nomad-app-preview.pages.dev`) o un subdominio que elijas. No toca Vercel ni el dominio del CRM.
- **Protegido:** Cloudflare Access pide tu correo y te manda un código antes de mostrar la página. Solo entran los correos que tú autorices.
- **Conectado solo a pruebas:** se compila con `npm run mobile:build:demo` (datos ficticios, sin backend). Cuando exista el ambiente de staging, una segunda variante usará `VITE_MOBILE_DATA=supabase` + llaves de staging. **Nunca** llaves de producción.
- **En tu iPhone:** abres la URL en Safari → Compartir → "Agregar a inicio". Se abre a pantalla completa como app.

### Configuración (requiere tu autorización y tu cuenta de Cloudflare)
1. Crear cuenta Cloudflare (gratis) y conectar el repo de GitHub.
2. Proyecto Pages: rama `nomad-mobile-app`, comando `npm ci && npm run mobile:build:demo`, carpeta de salida `mobile/dist`.
3. Regla SPA: agregar `mobile/public/_redirects` con `/* /index.html 200` (lo agrego cuando confirmes).
4. Zero Trust → Access → Application: proteger el dominio, política "Emails: tu correo (+ agentes de prueba)".

### Alternativas
- **Vercel (proyecto separado)** con *Deployment Protection*: funciona, pero la protección por contraseña es de planes de pago; la de "Vercel Authentication" exige que cada persona tenga cuenta de Vercel.
- **Netlify** con contraseña: plan de pago.

## Mientras tanto
- `npm run mobile:dev` levanta la app en modo demo en `http://localhost:5174`.
- Las capturas de pantalla de cada módulo se generan con Playwright (ver `mobile/README.md`).
