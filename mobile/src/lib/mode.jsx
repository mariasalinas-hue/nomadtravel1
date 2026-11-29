// Modo de la app y permisos de escritura por fases. Todo se decide al compilar (mobile/vite.config.js).
//
// Con datos reales del CRM la escritura se habilita por fases (VITE_MOBILE_WRITE_LEVEL):
//   none → solo lectura (default)
//   2a   → recordatorios del viaje, reporte "proveedor pagó a la agencia", tareas, ficha de agente
//   2b   → + clientes y cotizaciones (incluye "¡Se vendió!")
//   2c   → + captura y edición de reservaciones
//   full → todo
// La interfaz usa can(...) y la capa de datos (data/guardedSupabase.js) aplica la MISMA tabla:
// aunque un botón apareciera por error, la escritura no permitida no sale del teléfono.
import React from 'react';
import { Lock } from 'lucide-react';
import { Screen, Card, Button } from '@m/components/ui';

export const DATA_MODE = __NOMAD_DATA_MODE__; // 'mock' | 'supabase'
export const IS_DEMO = DATA_MODE === 'mock';
export const WRITE_LEVEL = __NOMAD_WRITE_LEVEL__; // 'none' | '2a' | '2b' | '2c' | 'full'

const LEVEL_CAPS = {
  none: [],
  '2a': ['reminders', 'commissionReport', 'tasks', 'profile'],
  '2b': ['reminders', 'commissionReport', 'tasks', 'profile', 'clients', 'trips'],
  '2c': ['reminders', 'commissionReport', 'tasks', 'profile', 'clients', 'trips', 'reservations'],
};
/** ¿La app permite esta capacidad? (en demo y en 'full', todo) */
export const can = (cap) => WRITE_LEVEL === 'full' || (LEVEL_CAPS[WRITE_LEVEL] || []).includes(cap);

/** Sin ninguna escritura (solo lectura total). */
export const READ_ONLY = WRITE_LEVEL === 'none';
/** Algún tipo de escritura está limitada: se muestra la franja de aviso. */
export const LIMITED = WRITE_LEVEL !== 'full';
export const LIMITED_LABEL =
  WRITE_LEVEL === 'none' ? 'Solo lectura · datos reales del CRM'
  : WRITE_LEVEL === '2a' ? 'Edición limitada · recordatorios, tareas y reporte de comisiones'
  : WRITE_LEVEL === '2b' ? 'Edición limitada · clientes, cotizaciones, recordatorios y comisiones'
  : 'Edición limitada';

// Funciones que necesitan infraestructura aún no desplegada: en demo se muestran;
// con datos reales solo si se habilitan explícitamente.
export const FEATURES = {
  push: IS_DEMO || import.meta.env.VITE_ENABLE_PUSH === 'true',
  teamEvents: IS_DEMO || import.meta.env.VITE_ENABLE_TEAM_EVENTS === 'true',
};

/** Muestra sus hijos solo si se permite la capacidad indicada. */
export function Writable({ cap, children, fallback = null }) {
  return can(cap) ? children : fallback;
}

/** Pantallas de captura/edición: si la fase no lo permite, muestra un aviso en lugar del formulario. */
export function WriteGate({ cap, children }) {
  if (can(cap)) return children;
  return (
    <Screen title="Aún no disponible" back>
      <Card className="p-5 mt-2 text-center">
        <Lock className="w-8 h-8 mx-auto text-nomad" />
        <p className="font-semibold mt-3">Esta función se habilitará en la siguiente fase</p>
        <p className="text-sm text-ink-2 mt-1">Estás viendo la información real del CRM. Crear y editar se activa por partes, conforme lo vamos validando.</p>
        <Button className="mt-4" to="/">Ir al inicio</Button>
      </Card>
    </Screen>
  );
}
