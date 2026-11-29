# Nomad App en TestFlight — qué necesitas (sin Mac)

## Cuentas y autorizaciones
1. **Apple Developer Program — cuenta de Organización** (USD 99/año).
   - Requiere número **D-U-N-S** de Nomad Travel Society (gratuito, tarda ~1–2 semanas si no lo tienen).
   - Tú serás *Account Holder*. Para compilar en la nube basta con darme/dar al servicio una **API Key de App Store Connect** (rol *App Manager*), no tu contraseña.
2. **App Store Connect**: crear la app "Nomad App" con Bundle ID `mx.nomadtravel.app` (lo podemos cambiar antes de crearla).
3. **TestFlight**: agregar a tus agentes como *testers internos* (hasta 100, deben estar en tu equipo de App Store Connect) o *externos* (requiere una revisión ligera de Apple).

## Certificados y firma (los gestiona el servicio en la nube)
- Certificado **Apple Distribution** + **Provisioning Profile** (App Store).
- Con la API Key, Codemagic o `fastlane match` los crean y renuevan automáticamente. No necesitas Xcode.

## Compilación en la nube (opciones)
| Opción | Pros | Contras |
|---|---|---|
| **Codemagic** (recomendado para empezar) | Plan gratuito con minutos macOS, soporta Capacitor, firma automática con API Key, sube a TestFlight | Otra cuenta que administrar |
| **GitHub Actions (macOS) + fastlane** | Todo en tu GitHub, sin otra plataforma | Más configuración inicial; cobro por minuto tras la cuota |
| Ionic Appflow | Hecho por los creadores de Capacitor | Caro para este tamaño de equipo |

Flujo de cualquier opción:
```
npm ci
npm run mobile:build          # usa variables del ambiente (staging o producción)
cd mobile && npx cap sync ios
xcodebuild archive … (lo hace el servicio) → sube .ipa a TestFlight
```

## Variables que necesita la build (en el servicio, nunca en el repo)
| Variable | Staging | Producción |
|---|---|---|
| `VITE_MOBILE_DATA` | `supabase` | `supabase` |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | proyecto de **staging** | proyecto actual (con tu autorización) |
| `VITE_CLERK_PUBLISHABLE_KEY` | instancia **development** de Clerk | instancia de producción (con tu autorización) |
| ❌ `SUPABASE_SERVICE_ROLE_KEY` | **nunca** en la app | **nunca** en la app |

## Pasos cuando tengas la cuenta
1. Me compartes (o cargas en Codemagic) la API Key de App Store Connect.
2. Autorizas el servicio de build elegido (y su costo, si aplica).
3. Configuro el workflow → primera build "Staging" en TestFlight.
4. Instalas **TestFlight** en tu iPhone/iPad y aceptas la invitación.
