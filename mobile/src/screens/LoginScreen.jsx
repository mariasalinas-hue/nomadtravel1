// Inicio de sesión con las MISMAS cuentas de Clerk del CRM.
// routing="hash": el flujo de Clerk vive dentro de esta pantalla, sin depender de
// rutas del servidor (necesario en Capacitor, donde no hay servidor web).
// Nota: el inicio con Google/OAuth dentro de WKWebView requiere configuración
// adicional (ver mobile/docs/AUDITORIA.md → Clerk + Capacitor). Correo + contraseña
// o código por correo funcionan sin cambios.
import React from 'react';
import { SignIn } from '@clerk/clerk-react';
import { NomadMark } from '@m/components/Brand';


export default function LoginScreen() {
  return (
    <div className="min-h-[100dvh] bg-canvas flex flex-col" style={{ paddingTop: 'var(--sat)', paddingBottom: 'var(--sab)' }}>
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-10">
        <NomadMark size={64} />
        <h1 className="mt-5 text-[26px] font-bold tracking-tight text-ink">Nomad App</h1>
        <p className="text-sm text-ink-2 mt-1">Nomad Travel Society</p>
        <div className="w-full max-w-sm mt-8">
          <SignIn
            routing="hash"
            appearance={{
              variables: { colorPrimary: '#2E442A', fontFamily: 'Montserrat Variable, sans-serif', borderRadius: '0.75rem' },
              elements: { card: 'shadow-none border border-[#E8EBE6]', rootBox: 'w-full', cardBox: 'w-full shadow-none' },
            }}
          />
        </div>
      </div>
      {__NOMAD_DATA_MODE__ === 'mock' && (
        <p className="text-center text-[12px] text-ink-3 pb-4">Ambiente de pruebas · información ficticia</p>
      )}
    </div>
  );
}
