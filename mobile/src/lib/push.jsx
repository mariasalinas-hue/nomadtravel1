// Notificaciones push (APNs) de Nomad App.
//
// Flujo:
//   1. La agente activa las notificaciones (pide permiso de iOS una sola vez).
//   2. iOS entrega un token de dispositivo → se registra en la edge function `push-register`
//      con la sesión de Clerk (el servidor toma el correo del token verificado).
//   3. El servidor (`push-dispatch`) manda los avisos; al tocar uno se abre la pantalla indicada.
//
// Solo funciona en la app instalada (Capacitor iOS) y con datos conectados. En la vista
// previa web / modo demo se muestra el diseño pero no se registra nada.
import { FEATURES, READ_ONLY } from '@m/lib/mode';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import { isNative } from '@m/lib/platform';

export const PUSH_CATEGORIES = [
  { key: 'pagos_proveedor', label: 'Pagos a proveedores', hint: '3 días antes y el día que vencen' },
  { key: 'salidas', label: 'Salidas de clientes', hint: '1 mes, 15 días, 1 semana y 2 días antes' },
  { key: 'pagos_cliente', label: 'Pagos de clientes', hint: 'Cobros que vencen mañana y pagos confirmados' },
  { key: 'comisiones', label: 'Comisiones', hint: 'Por cobrar al terminar el viaje, llegó a la agencia y pagada' },
  { key: 'recordatorios', label: 'Recordatorios de viaje', hint: 'Cuando se activa una etapa del checklist' },
  { key: 'eventos', label: 'Eventos del equipo', hint: 'Invitaciones y recordatorios de comidas, juntas, etc.' },
];

const TOKEN_KEY = 'nomad_push_token';
const PREFS_KEY = 'nomad_push_prefs';
const ENDPOINT = `${(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/push-register`;
const APNS_ENV = import.meta.env.VITE_APNS_ENV === 'development' ? 'development' : 'production';

const read = (k, fallback) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch { /* noop */ }
};

const DEFAULT_PREFS = Object.fromEntries(PUSH_CATEGORIES.map((c) => [c.key, true]));
const PushCtx = createContext(null);

export function PushProvider({ children }) {
  const navigate = useNavigate();
  const { getToken } = useAuth();
  // 'unavailable' (web/demo) | 'prompt' | 'denied' | 'granted' | 'registered' | 'error'
  const [status, setStatus] = useState(() => (canUsePush() ? 'checking' : 'unavailable'));
  const [prefs, setPrefsState] = useState(() => ({ ...DEFAULT_PREFS, ...read(PREFS_KEY, {}) }));
  const [error, setError] = useState(null);
  const pluginRef = useRef(null);

  const call = useCallback(
    async (body) => {
      const token = await getToken();
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      return data;
    },
    [getToken]
  );

  // Listeners nativos (una sola vez)
  useEffect(() => {
    if (!canUsePush()) return undefined;
    let handles = [];
    let alive = true;
    (async () => {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      pluginRef.current = PushNotifications;
      handles = await Promise.all([
        PushNotifications.addListener('registration', async ({ value }) => {
          write(TOKEN_KEY, value);
          try {
            const r = await call({ action: 'register', token: value, apns_env: APNS_ENV, app_version: __NOMAD_APP_VERSION__, prefs: read(PREFS_KEY, {}) });
            if (r?.prefs) {
              const merged = { ...DEFAULT_PREFS, ...r.prefs };
              setPrefsState(merged);
              write(PREFS_KEY, merged);
            }
            if (alive) setStatus('registered');
          } catch (e) {
            if (alive) { setError(e.message); setStatus('error'); }
          }
        }),
        PushNotifications.addListener('registrationError', (e) => {
          if (alive) { setError(e?.error || 'No se pudo registrar el dispositivo'); setStatus('error'); }
        }),
        // Al tocar una notificación: abrir la pantalla que indica el servidor
        PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
          const route = notification?.data?.route;
          if (typeof route === 'string' && route.startsWith('/')) navigate(route);
        }),
      ]);
      const perm = await PushNotifications.checkPermissions();
      if (!alive) return;
      if (perm.receive === 'granted') {
        setStatus('granted');
        await PushNotifications.register(); // refresca el token en cada arranque
      } else {
        setStatus(perm.receive === 'denied' ? 'denied' : 'prompt');
      }
    })().catch((e) => { setError(e.message); setStatus('error'); });
    return () => {
      alive = false;
      handles.forEach((h) => h?.remove?.());
    };
  }, [call, navigate]);

  const enable = useCallback(async () => {
    const P = pluginRef.current;
    if (!P) return;
    const perm = await P.requestPermissions();
    if (perm.receive !== 'granted') {
      setStatus('denied');
      return;
    }
    setStatus('granted');
    await P.register();
  }, []);

  const setPref = useCallback(
    async (key, value) => {
      const next = { ...prefs, [key]: value };
      setPrefsState(next);
      write(PREFS_KEY, next);
      const token = read(TOKEN_KEY, null);
      if (token && status === 'registered') {
        try {
          await call({ action: 'prefs', token, prefs: { [key]: value } });
        } catch (e) {
          setError(e.message);
        }
      }
    },
    [prefs, status, call]
  );

  const sendTest = useCallback(async () => {
    const token = read(TOKEN_KEY, null);
    if (!token) throw new Error('Este dispositivo aún no está registrado');
    return call({ action: 'test', token });
  }, [call]);

  // Al cerrar sesión: este teléfono deja de recibir avisos de esta agente
  const unregister = useCallback(async () => {
    const token = read(TOKEN_KEY, null);
    if (!token || !canUsePush()) return;
    try {
      await call({ action: 'unregister', token });
    } catch { /* si falla la red, el servidor lo desactiva cuando se registre otra cuenta */ }
  }, [call]);

  const value = useMemo(() => ({ status, prefs, error, enable, setPref, sendTest, unregister }), [status, prefs, error, enable, setPref, sendTest, unregister]);
  return <PushCtx.Provider value={value}>{children}</PushCtx.Provider>;
}

export function usePush() {
  return useContext(PushCtx) || { status: 'unavailable', prefs: DEFAULT_PREFS, enable: async () => {}, setPref: async () => {}, sendTest: async () => {}, unregister: async () => {} };
}

function canUsePush() {
  return FEATURES.push && !READ_ONLY && isNative() && __NOMAD_DATA_MODE__ !== 'mock' && !!import.meta.env.VITE_SUPABASE_URL;
}
