// Consultas de la app móvil. Siempre en "vista de agente": solo la información
// creada por la agente autenticada (created_by = su email), igual que el CRM.
//
// Diferencia intencional con el CRM: aquí los servicios y pagos se piden al
// servidor YA filtrados por los ids de sus viajes (filter con IN) en lugar de
// descargar la tabla completa y filtrar en el navegador. Menos datos por la red
// del celular y menos exposición de información ajena.
//
// Los queryKeys reutilizan los nombres del CRM ('soldTrips', 'tripServices', ...)
// para que las invalidaciones de la lógica compartida (soldTripRecalculations,
// useTripMutations) refresquen también estas pantallas.
import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useUser } from '@clerk/clerk-react';
import { supabaseAPI } from '@/api/supabaseClient';

const E = supabaseAPI.entities;

export function useAgent() {
  const { user, isLoaded } = useUser();
  return useMemo(() => {
    if (!user) return { agent: null, isLoaded };
    return {
      isLoaded,
      agent: {
        id: user.id,
        email: user.primaryEmailAddress?.emailAddress,
        full_name: user.fullName || user.username || '',
        first_name: user.firstName || (user.fullName || '').split(' ')[0] || '',
        image: user.imageUrl || null,
      },
    };
  }, [user, isLoaded]);
}

const STALE = 30_000;

export function useMyUserRecord() {
  const { agent } = useAgent();
  return useQuery({
    queryKey: ['currentUserRecord', agent?.email],
    queryFn: async () => (await E.User.filter({ email: agent.email }))?.[0] || null,
    enabled: !!agent?.email,
    staleTime: 5 * 60_000,
  });
}

export function useMyClients() {
  const { agent } = useAgent();
  return useQuery({
    queryKey: ['clients', agent?.email, false],
    queryFn: () => E.Client.filter({ created_by: agent.email }),
    enabled: !!agent?.email,
    staleTime: STALE,
  });
}

export function useMyTrips() {
  const { agent } = useAgent();
  return useQuery({
    queryKey: ['trips', agent?.email, false],
    queryFn: () => E.Trip.filter({ created_by: agent.email }),
    enabled: !!agent?.email,
    staleTime: STALE,
  });
}

export function useMySoldTrips() {
  const { agent } = useAgent();
  return useQuery({
    queryKey: ['soldTrips', agent?.email, false],
    queryFn: () => E.SoldTrip.filter({ created_by: agent.email }),
    enabled: !!agent?.email,
    staleTime: STALE,
  });
}

// Filtro IN partido en bloques: una agente con cientos de viajes generaría una URL demasiado
// larga para el servidor (cada id ocupa ~37 caracteres). 100 ids por consulta ≈ 4 KB.
const CHUNK = 100;
async function filterInChunks(entity, column, ids) {
  if (!ids.length) return [];
  const out = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    out.push(...(await entity.filter({ [column]: ids.slice(i, i + CHUNK) })));
  }
  return out;
}

// Hijos (servicios/pagos) de MIS viajes vendidos, filtrados en el servidor.
function useChildrenOfMyTrips(key, entity) {
  const { agent } = useAgent();
  const { data: soldTrips = [], isSuccess } = useMySoldTrips();
  const ids = useMemo(() => soldTrips.map((t) => t.id).sort(), [soldTrips]);
  return useQuery({
    queryKey: [key, agent?.email, ids.join(',')],
    queryFn: () => filterInChunks(entity, 'sold_trip_id', ids),
    enabled: !!agent?.email && isSuccess,
    staleTime: STALE,
  });
}

export const useMyServices = () => useChildrenOfMyTrips('allServices', E.TripService);
export const useMyClientPayments = () => useChildrenOfMyTrips('allClientPayments', E.ClientPayment);
export const useMySupplierPayments = () => useChildrenOfMyTrips('allSupplierPayments', E.SupplierPayment);
export const useMyPaymentPlans = () => useChildrenOfMyTrips('allPaymentPlans', E.ClientPaymentPlan);
export const useMyTripReminders = () => useChildrenOfMyTrips('myTripReminders', E.TripReminder);

export function useSuppliers() {
  return useQuery({ queryKey: ['suppliers'], queryFn: () => E.Supplier.list(), staleTime: 5 * 60_000 });
}

export function useSupplierContacts(supplierId) {
  return useQuery({
    queryKey: ['supplierContacts', supplierId],
    queryFn: () => E.SupplierContact.filter({ supplier_id: supplierId }),
    enabled: !!supplierId,
  });
}

// Credenciales: solo en memoria y por poco tiempo. Nunca se persisten en el dispositivo.
export function useCredentials() {
  return useQuery({
    queryKey: ['credentials'],
    queryFn: () => E.Credential.list(),
    staleTime: 60_000,
    gcTime: 2 * 60_000,
  });
}

// Mutaciones genéricas de alta/edición con invalidación de las listas del agente.
export function useEntityMutation(entityName, { invalidate = [] } = {}) {
  const qc = useQueryClient();
  const { agent } = useAgent();
  const entity = E[entityName];
  const done = () => invalidate.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  return {
    create: useMutation({
      mutationFn: (data) => entity.create({ ...data, created_by: agent?.email }),
      onSuccess: done,
    }),
    update: useMutation({
      mutationFn: ({ id, data }) => entity.update(id, data),
      onSuccess: done,
    }),
  };
}

export { supabaseAPI };
