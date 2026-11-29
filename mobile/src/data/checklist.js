// Palomear pendientes con un toque.
//
//  • Recordatorio del viaje → trip_reminders.completed (en el CRM, igual que TripRemindersList)
//  • Tarea                  → tasks.completed
//  • Comisión por cobrar    → trip_services.paid_to_agency (+ fecha), igual que "Pagado a agencia" de Mis Comisiones
//  • Pago a proveedor / cobro a cliente → SOLO en este celular. Registrar un pago lleva montos y
//    comprobantes en el CRM; palomearlo aquí no cambia ningún dato del CRM, solo lo marca como atendido.
import { useCallback, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabaseAPI, useAgent } from '@m/data/queries';
import { paidToAgencyPatch, undoPaidToAgencyPatch } from '@m/shared/logic/commissions';
import { friendlyError } from '@m/components/ui';
import { haptic } from '@m/lib/platform';

const E = supabaseAPI.entities;

/** Marcas personales (solo en este dispositivo) para pendientes que no se registran desde la app. */
export function useLocalDone() {
  const { agent } = useAgent();
  const key = `nomad_done:${agent?.email || 'anon'}`;
  const read = () => {
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); }
  };
  const [done, setDone] = useState(read);
  const toggle = useCallback((id) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      try { localStorage.setItem(key, JSON.stringify([...next])); } catch { /* noop */ }
      return next;
    });
    haptic();
  }, [key]);
  return { isDone: (id) => done.has(id), toggle };
}

/** Acciones que sí se guardan en el CRM, con aviso y opción de deshacer. */
export function useChecklistActions() {
  const qc = useQueryClient();
  const refresh = () => {
    ['myTripReminders', 'tripReminders', 'tasks', 'allServices', 'tripServices'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };
  const run = useMutation({
    mutationFn: ({ entity, id, data }) => E[entity].update(id, data),
    onSuccess: refresh,
    onError: (e) => toast.error(`No se pudo guardar. ${friendlyError(e)}`),
  });

  const save = (entity, id, data, undoData, message) =>
    run.mutate({ entity, id, data }, {
      onSuccess: () => {
        haptic();
        toast.success(message, { action: { label: 'Deshacer', onClick: () => run.mutate({ entity, id, data: undoData }) } });
      },
    });

  return {
    pending: run.isPending ? run.variables?.id : null,
    toggleReminder: (r) => save('TripReminder', r.id, { completed: !r.completed }, { completed: !!r.completed }, r.completed ? 'Recordatorio pendiente otra vez' : 'Recordatorio hecho ✓'),
    toggleTask: (t) => save('Task', t.id, { completed: !t.completed }, { completed: !!t.completed }, t.completed ? 'Tarea pendiente otra vez' : 'Tarea hecha ✓'),
    toggleCommission: (s) =>
      s.paid_to_agency
        ? save('TripService', s.id, undoPaidToAgencyPatch(), paidToAgencyPatch(s), 'Reporte de comisión deshecho')
        : save('TripService', s.id, paidToAgencyPatch(s), undoPaidToAgencyPatch(), 'Comisión reportada: el proveedor pagó a la agencia ✓'),
  };
}
