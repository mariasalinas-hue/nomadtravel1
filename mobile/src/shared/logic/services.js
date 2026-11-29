// Reglas de servicios/reservaciones — COPIA FIEL de ServiceForm.jsx (handleSubmit, L451-533)
// para que una reservación capturada en el celular quede guardada EXACTAMENTE igual
// que si se capturara en Corsario (mismas columnas, mismo metadata, mismas validaciones).
import { differenceInDays } from 'date-fns';
import { parseLocalDate } from '@/components/utils/dateHelpers';

// ServiceForm.jsx:350 — valores por defecto de un servicio nuevo
export const SERVICE_DEFAULTS = Object.freeze({
  service_type: 'hotel',
  total_price: 0,
  commission: 0,
  booked_by: 'montecito',
  notes: '',
  reservation_status: 'reservado',
  local_currency: 'USD',
  local_amount: 0,
});

// Fee de YTC ($5 USD por pasajero, ServiceForm.jsx:446): REGLA ELIMINADA por decisión de la dueña
// del proyecto (29 nov 2026: "ya no se usa"). El precio del servicio es exactamente el capturado.
// Se conserva la función (siempre 0) para que metadata.ytc_fee quede en 0, igual que un servicio sin fee.
// ⚠️ El CRM de escritorio todavía lo suma: hay que quitarlo también en ServiceForm.jsx (rama main).
export const computeYtcFee = () => 0;

// ServiceForm.jsx:733 / 1286 — noches calculadas
export const nightsBetween = (from, to) => {
  const a = parseLocalDate(from);
  const b = parseLocalDate(to);
  if (!a || !b) return null;
  const n = differenceInDays(b, a);
  return n > 0 ? n : null;
};

// ServiceForm.jsx:451-465 — validaciones (mismas reglas, devueltas como lista en lugar de alert)
export function validateService(f) {
  const errors = {};
  if (!f.total_price || Number(f.total_price) <= 0) errors.total_price = 'Ingresa un precio total válido';
  if (f.payment_type !== 'neto' && f.payment_type !== 'bruto') errors.payment_type = 'Selecciona el tipo de comisión: NETO o BRUTO';
  return errors;
}

// ServiceForm.jsx:471 — nombre del servicio por tipo
export function buildServiceName(f) {
  switch (f.service_type) {
    case 'hotel':
      return f.hotel_name || 'Hotel';
    case 'vuelo': {
      const airlineName = f.airline === 'Otro' ? f.airline_other || 'Vuelo' : f.airline || 'Vuelo';
      return `${airlineName} ${f.flight_number || ''}`.trim();
    }
    case 'traslado':
      return `${f.transfer_origin || ''} → ${f.transfer_destination || ''}`.trim() || 'Traslado';
    case 'tour':
      return f.tour_name || 'Tour';
    case 'crucero':
      return f.cruise_ship || f.cruise_line || 'Crucero';
    case 'tren':
      return `${f.train_operator || 'Tren'} ${f.train_number || ''}`.trim();
    case 'dmc':
      return f.dmc_name || 'DMC';
    case 'otro':
      return f.other_name || f.other_description?.substring(0, 50) || 'Servicio';
    default:
      return 'Servicio';
  }
}

// ServiceForm.jsx:503-533 — payload final (columnas base + metadata)
export function buildServicePayload(formData, soldTripId) {
  const ytcFee = computeYtcFee(formData);
  const finalPrice = (parseFloat(formData.total_price) || 0) + ytcFee;
  const baseFields = {
    service_type: formData.service_type,
    service_name: buildServiceName(formData),
    sold_trip_id: soldTripId,
    price: finalPrice,
    commission: formData.commission || 0,
    payment_type: formData.payment_type,
    notes: formData.notes || '',
    payment_date: formData.commission_payment_date || null,
    start_date:
      formData.check_in || formData.flight_date || formData.tour_date || formData.cruise_departure_date ||
      formData.train_date || formData.dmc_date || formData.other_date || null,
    end_date: formData.check_out || formData.cruise_arrival_date || null,
  };
  const metadata = { ...formData };
  metadata.ytc_fee = ytcFee;
  [
    'service_type', 'service_name', 'sold_trip_id', 'total_price', 'commission',
    'notes', 'commission_payment_date', 'id', 'price', 'created_date', 'created_by',
    'updated_date', 'start_date', 'end_date', 'payment_date', 'amount_paid_to_supplier',
    'is_deleted', 'metadata',
  ].forEach((key) => delete metadata[key]);
  return { ...baseFields, metadata };
}

// Huella para detectar duplicados ANTES de guardar (no existe en el CRM; solo avisa, no bloquea).
// Dos servicios se consideran posible duplicado si comparten viaje, tipo, nombre y fecha de inicio.
export function findPossibleDuplicate(payload, existingServices) {
  const norm = (s) => String(s || '').trim().toLowerCase();
  return existingServices.find(
    (s) =>
      s.service_type === payload.service_type &&
      norm(s.service_name) === norm(payload.service_name) &&
      (s.start_date || null) === (payload.start_date || null) &&
      (s.reservation_status || s.metadata?.reservation_status) !== 'cancelado'
  );
}
