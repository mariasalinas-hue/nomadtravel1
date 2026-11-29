// Doble de @clerk/clerk-react para el MODO DEMO (datos ficticios).
// Simula una sesión de agente para poder probar la interfaz sin tocar las cuentas
// reales de Clerk. Solo se usa cuando VITE_MOBILE_DATA=mock (ver mobile/vite.config.js).
import React, { createContext, useContext, useMemo, useState, useCallback } from 'react';
import { DEMO_AGENT } from '@m/data/seed';

const KEY = 'nomad_demo_session';
const Ctx = createContext(null);

const read = () => {
  try { return localStorage.getItem(KEY) !== 'signed_out'; } catch { return true; }
};

function buildUser() {
  return {
    id: DEMO_AGENT.clerk_id,
    fullName: DEMO_AGENT.full_name,
    firstName: DEMO_AGENT.full_name.split(' ')[0],
    username: 'demo',
    imageUrl: null,
    primaryEmailAddress: { emailAddress: DEMO_AGENT.email },
    publicMetadata: { role: 'user' },
  };
}

export function ClerkProvider({ children }) {
  const [signedIn, setSignedIn] = useState(read);
  const signOut = useCallback(async () => {
    try { localStorage.setItem(KEY, 'signed_out'); } catch { /* noop */ }
    setSignedIn(false);
  }, []);
  const signIn = useCallback(() => {
    try { localStorage.removeItem(KEY); } catch { /* noop */ }
    setSignedIn(true);
  }, []);
  const value = useMemo(() => ({ signedIn, signOut, signIn, user: signedIn ? buildUser() : null }), [signedIn, signOut, signIn]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUser() {
  const c = useContext(Ctx);
  return { isLoaded: true, isSignedIn: !!c?.signedIn, user: c?.user || null };
}

export function useClerk() {
  const c = useContext(Ctx);
  return { signOut: c?.signOut, openUserProfile: () => {}, __demoSignIn: c?.signIn };
}

export function useAuth() {
  const c = useContext(Ctx);
  return { isLoaded: true, isSignedIn: !!c?.signedIn, getToken: async () => null, signOut: c?.signOut };
}

export function SignedIn({ children }) { return useUser().isSignedIn ? children : null; }
export function SignedOut({ children }) { return useUser().isSignedIn ? null : children; }
export function UserButton() { return null; }
export function SignInButton({ children }) { return children || null; }

export function SignIn() {
  const c = useContext(Ctx);
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2 text-center">Modo demo · datos ficticios</p>
      <button
        type="button"
        onClick={() => c?.signIn()}
        className="w-full h-12 rounded-xl bg-nomad text-white font-semibold active:opacity-90"
      >
        Entrar como {DEMO_AGENT.full_name}
      </button>
    </div>
  );
}
