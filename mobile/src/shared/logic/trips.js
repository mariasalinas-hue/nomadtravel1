// Reglas de viajes en proceso — COPIA FIEL de src/pages/Trips.jsx y src/components/trips/TripForm.jsx.

// Trips.jsx:26
export const STAGES = [
  { key: 'nuevo', label: 'Nuevo', color: '#3b82f6' },
  { key: 'cotizando', label: 'Cotizando', color: '#eab308' },
  { key: 'propuesta_enviada', label: 'Propuesta enviada', color: '#a855f7' },
  { key: 'aceptado', label: 'Aceptado', color: '#22c55e' },
  { key: 'vendido', label: 'Vendido', color: '#2E442A' },
  { key: 'perdido', label: 'Perdido', color: '#ef4444' },
];
export const STAGE_ORDER = ['nuevo', 'cotizando', 'propuesta_enviada', 'aceptado', 'vendido'];
export const stageOf = (key) => STAGES.find((s) => s.key === key) || STAGES[0];

// Trips.jsx:39 — el SoldTrip exige estos datos (NOT NULL en la base)
export const missingForSold = (t = {}) => {
  const missing = [];
  if (!t.client_name) missing.push('Cliente');
  if (!t.destination) missing.push('Destino');
  if (!t.start_date) missing.push('Fecha de inicio');
  if (!t.end_date) missing.push('Fecha de fin');
  return missing;
};

// TripForm.jsx:188-202 — validaciones del formulario de viaje
export function validateTrip(t) {
  const errors = {};
  if (!t.client_id) errors.client_id = 'Selecciona un cliente';
  if (!t.destination) errors.destination = 'Indica el destino';
  if (!t.start_date) errors.start_date = 'Indica la fecha de inicio';
  if (t.end_date && t.start_date && t.end_date < t.start_date) errors.end_date = 'La fecha de regreso es anterior a la salida';
  if (t.stage === 'perdido' && !t.lost_reason) errors.lost_reason = 'Indica el motivo';
  if (t.stage === 'vendido') {
    const missing = missingForSold(t);
    if (missing.length) errors.stage = `Para marcar como vendido completa: ${missing.join(', ')}`;
  }
  return errors;
}

// TripForm.jsx:207-224 — payload de un viaje (un cliente principal)
export function buildTripPayload(form, client) {
  return {
    trip_name: form.trip_name || '',
    client_id: client?.id || null,
    client_name: client ? clientFullName(client) : '',
    destination: form.destination || '',
    start_date: form.start_date || null,
    end_date: form.end_date || null,
    travelers: Number(form.travelers) || 1,
    budget: form.budget === '' || form.budget == null ? null : Number(form.budget),
    mood: form.mood ?? null,
    stage: form.stage || 'nuevo',
    notes: form.notes || '',
    lost_reason: form.stage === 'perdido' ? form.lost_reason || '' : null,
    metadata: {
      ...(form.metadata || {}),
      clients: client ? [{ id: client.id, name: clientFullName(client) }] : [],
      client_ids: client ? [client.id] : [],
    },
  };
}

// Trips.jsx:156-178 — SoldTrip que se crea al pasar un viaje a "vendido"
export function soldTripFromTrip(tripId, data) {
  return {
    trip_id: tripId,
    client_id: data.client_id || null,
    client_name: data.client_name || '',
    destination: data.destination || '',
    start_date: data.start_date || null,
    end_date: data.end_date || null,
    num_adults: data.travelers || 0,
    num_children: 0,
    travelers: data.travelers || 0,
    total_price: 0,
    total_commission: 0,
    total_paid_by_client: 0,
    total_paid_to_suppliers: 0,
    currency: 'USD',
    status: 'pendiente',
    is_deleted: false,
    metadata: {
      trip_name: data.trip_name || null,
      clients: data.metadata?.clients || [{ id: data.client_id, name: data.client_name }],
      client_ids: data.metadata?.client_ids || [data.client_id],
    },
  };
}

export const clientFullName = (c) =>
  c ? (c.first_name || c.last_name ? `${c.first_name || ''} ${c.last_name || ''}`.trim() : c.name || '') : '';
