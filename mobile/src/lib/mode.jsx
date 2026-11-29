// Modo de la app y funciones habilitadas. Todo se decide al compilar (mobile/vite.config.js).
import React from 'react';
import { Lock } from 'lucide-react';
import { Screen, Card, Button } from '@m/components/ui';

export const DATA_MODE = __NOMAD_DATA_MODE__; // 'mock' | 'supabase'
export const IS_DEMO = DATA_MODE === 'mock';
/** Conectada a la base real del CRM sin permiso de escritura (fase de validación). */
export const READ_ONLY = __NOMAD_READ_ONLY__;

// Funciones que necesitan infraestructura aún no desplegada: en demo se muestran;
// con datos reales solo si se habilitan explícitamente.
export const FEATURES = {
  push: IS_DEMO || import.meta.env.VITE_ENABLE_PUSH === 'true',
  teamEvents: IS_DEMO || import.meta.env.VITE_ENABLE_TEAM_EVENTS === 'true',
};

/** Muestra sus hijos solo cuando la app permite crear/editar. */
export function Writable({ children, fallback = null }) {
  return READ_ONLY ? fallback : children;
}

/** Pantallas de captura/edición: en solo lectura muestran un aviso en lugar del formulario. */
export function WriteGate({ children }) {
  if (!READ_ONLY) return children;
  return (
    <Screen title="Solo lectura" back>
      <Card className="p-5 mt-2 text-center">
        <Lock className="w-8 h-8 mx-auto text-nomad" />
        <p className="font-semibold mt-3">Por ahora la app está en modo solo lectura</p>
        <p className="text-sm text-ink-2 mt-1">Estás viendo la información real del CRM. Crear y editar se habilitará cuando terminemos de validar.</p>
        <Button className="mt-4" to="/">Ir al inicio</Button>
      </Card>
    </Screen>
  );
}
