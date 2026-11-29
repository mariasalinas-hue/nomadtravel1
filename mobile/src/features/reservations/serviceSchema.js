// Esquema de campos de la captura móvil de reservaciones.
//
// ⚠️ Las CLAVES de cada campo son exactamente las de ServiceForm.jsx (Corsario), para
// que una reservación capturada en el celular se guarde igual que en el CRM. Las listas
// de opciones vienen del archivo sincronizado (serviceCatalogs.generated.js) + las
// opciones administrables (tabla service_dropdown_options), igual que el CRM.
//
// La diferencia es solo visual: cada tipo tiene "Lo esencial" (lo que casi siempre se
// captura) y "Más detalles" (colapsado) para que el formulario se sienta corto.
import {
  SERVICE_TYPES, MEAL_PLANS, BOOKED_BY, PAYMENT_TYPE, FLIGHT_CONSOLIDATORS, RESERVED_BY, AIRLINES,
  HOTEL_CHAINS, CRUISE_LINES, CRUISE_PROVIDERS, TRAIN_PROVIDERS, CURRENCIES, CABIN_TYPES, HOTEL_BRANDS, mergeOptions,
} from '@m/shared/corsario/serviceCatalogs.generated';
import { Hotel, Plane, Car, Compass, Ship, TrainFront, Building2, Package } from 'lucide-react';

export { SERVICE_TYPES, BOOKED_BY, PAYMENT_TYPE, CURRENCIES };

export const TYPE_META = {
  hotel: { icon: Hotel, hint: 'Hospedaje' },
  vuelo: { icon: Plane, hint: 'Aéreo' },
  traslado: { icon: Car, hint: 'Transporte' },
  tour: { icon: Compass, hint: 'Actividad' },
  crucero: { icon: Ship, hint: 'Naviera' },
  tren: { icon: TrainFront, hint: 'Ferroviario' },
  dmc: { icon: Building2, hint: 'Operador local' },
  otro: { icon: Package, hint: 'Cualquier otro' },
};

export const RESERVATION_STATUSES = [
  { value: 'reservado', label: 'Reservado' },
  { value: 'pagado', label: 'Pagado' },
  { value: 'cancelado', label: 'Cancelado' },
];
const TRANSFER_TYPES = [{ value: 'privado', label: 'Privado' }, { value: 'compartido', label: 'Compartido' }];

// Combina catálogos fijos + opciones administrables (misma lógica que ServiceForm)
export function buildCatalogs(customOptions = []) {
  const by = (cat) => customOptions.filter((o) => o.category === cat);
  const extraAirlines = by('airline').filter((o) => o.is_active && !AIRLINES.includes(o.label)).map((o) => o.label);
  return {
    airlines: [...AIRLINES, ...extraAirlines],
    hotelChains: mergeOptions(HOTEL_CHAINS, by('hotel_chain')),
    reservedBy: mergeOptions(RESERVED_BY, by('hotel_reserved_by')),
    cruiseLines: mergeOptions(CRUISE_LINES, by('cruise_line')),
    cruiseProviders: mergeOptions(CRUISE_PROVIDERS, by('cruise_provider')),
    trainProviders: mergeOptions(TRAIN_PROVIDERS, by('train_provider')),
    flightConsolidators: { ...FLIGHT_CONSOLIDATORS, iata_nomad: mergeOptions(FLIGHT_CONSOLIDATORS.iata_nomad, by('flight_consolidator_nomad')) },
  };
}

// kind: text | number | int | date | time | datetime | select | picker | textarea | nights
// when(form): mostrar solo si se cumple. dateFrom: autollenar con fecha del viaje.
export function fieldsFor(type, cat) {
  const F = {
    hotel: {
      main: [
        { key: 'hotel_name', label: 'Hotel', kind: 'text', autoFocus: true, placeholder: 'Nombre del hotel' },
        { key: 'check_in', label: 'Check-in', kind: 'date', dateFrom: 'start', half: true },
        { key: 'check_out', label: 'Check-out', kind: 'date', dateFrom: 'end', half: true, min: 'check_in' },
        { key: 'nights', label: 'Noches', kind: 'nights', from: 'check_in', to: 'check_out' },
        { key: 'room_type', label: 'Tipo de habitación', kind: 'text' },
        { key: 'meal_plan', label: 'Plan de alimentos', kind: 'select', options: MEAL_PLANS, half: true },
        { key: 'num_rooms', label: '# Habitaciones', kind: 'int', half: true },
      ],
      more: [
        { key: 'hotel_chain', label: 'Cadena', kind: 'picker', options: cat.hotelChains, resets: ['hotel_brand', 'hotel_brand_other'] },
        { key: 'hotel_chain_other', label: 'Otra cadena', kind: 'text', when: (f) => f.hotel_chain === 'otro' },
        { key: 'hotel_brand', label: 'Sub-marca', kind: 'select', options: (f) => HOTEL_BRANDS[f.hotel_chain] || [], when: (f) => !!f.hotel_chain },
        { key: 'hotel_brand_other', label: 'Otra sub-marca', kind: 'text', when: (f) => f.hotel_brand === 'otro' },
        { key: 'hotel_city', label: 'Ciudad', kind: 'text' },
        { key: 'reservation_number', label: '# Reserva / confirmación', kind: 'text' },
      ],
    },
    vuelo: {
      main: [
        { key: 'airline', label: 'Aerolínea', kind: 'picker', options: cat.airlines },
        { key: 'airline_other', label: 'Otra aerolínea', kind: 'text', when: (f) => f.airline === 'Otro' },
        { key: 'route', label: 'Ruta', kind: 'text', placeholder: 'MEX – MAD' },
        { key: 'flight_number', label: '# Vuelo', kind: 'text', half: true, autoCapitalize: 'characters' },
        { key: 'flight_date', label: 'Fecha', kind: 'date', dateFrom: 'start', half: true },
        { key: 'departure_time', label: 'Salida', kind: 'time', half: true },
        { key: 'arrival_time', label: 'Llegada', kind: 'time', half: true },
        { key: 'passengers', label: 'Pasajeros', kind: 'int', half: true, defaultFrom: 'travelers' },
        { key: 'flight_class', label: 'Clase', kind: 'text', half: true, placeholder: 'Business' },
      ],
      more: [
        { key: 'baggage_included', label: 'Equipaje incluido', kind: 'text' },
        { key: 'flight_reservation_number', label: '# Reserva (PNR)', kind: 'text', autoCapitalize: 'characters' },
      ],
    },
    traslado: {
      main: [
        { key: 'transfer_type', label: 'Tipo', kind: 'select', options: TRANSFER_TYPES, default: 'privado' },
        { key: 'transfer_origin', label: 'Origen', kind: 'text', placeholder: 'Aeropuerto' },
        { key: 'transfer_destination', label: 'Destino', kind: 'text', placeholder: 'Hotel' },
        { key: 'transfer_datetime', label: 'Fecha y hora', kind: 'datetime' },
        { key: 'transfer_passengers', label: 'Pasajeros', kind: 'int', half: true, defaultFrom: 'travelers' },
      ],
      more: [{ key: 'vehicle', label: 'Vehículo', kind: 'text' }],
    },
    tour: {
      main: [
        { key: 'tour_name', label: 'Tour', kind: 'text', autoFocus: true },
        { key: 'tour_city', label: 'Ciudad', kind: 'text', half: true },
        { key: 'tour_date', label: 'Fecha', kind: 'date', dateFrom: 'start', half: true },
        { key: 'tour_people', label: 'Personas', kind: 'int', half: true, defaultFrom: 'travelers' },
        { key: 'tour_duration', label: 'Duración', kind: 'text', half: true },
      ],
      more: [
        { key: 'tour_includes', label: 'Incluye', kind: 'textarea' },
        { key: 'tour_reservation_number', label: '# Reserva', kind: 'text' },
      ],
    },
    crucero: {
      main: [
        { key: 'cruise_line', label: 'Naviera', kind: 'picker', options: cat.cruiseLines },
        { key: 'cruise_ship', label: 'Barco', kind: 'text' },
        { key: 'cruise_departure_date', label: 'Salida', kind: 'date', dateFrom: 'start', half: true },
        { key: 'cruise_arrival_date', label: 'Llegada', kind: 'date', dateFrom: 'end', half: true, min: 'cruise_departure_date' },
        { key: 'cruise_nights', label: 'Noches', kind: 'nights', from: 'cruise_departure_date', to: 'cruise_arrival_date' },
        { key: 'cruise_cabin_type', label: 'Tipo de cabina', kind: 'select', options: CABIN_TYPES },
      ],
      more: [
        { key: 'cruise_itinerary', label: 'Itinerario', kind: 'textarea' },
        { key: 'cruise_departure_port', label: 'Puerto de salida', kind: 'text', half: true },
        { key: 'cruise_arrival_port', label: 'Puerto de llegada', kind: 'text', half: true },
        { key: 'cruise_cabin_number', label: '# Cabina', kind: 'text', half: true },
        { key: 'cruise_passengers', label: 'Pasajeros', kind: 'int', half: true, defaultFrom: 'travelers' },
        { key: 'cruise_reservation_number', label: '# Reserva', kind: 'text' },
      ],
    },
    tren: {
      main: [
        { key: 'train_operator', label: 'Operador', kind: 'text', half: true },
        { key: 'train_number', label: '# Tren', kind: 'text', half: true },
        { key: 'train_route', label: 'Ruta', kind: 'text' },
        { key: 'train_date', label: 'Fecha', kind: 'date', dateFrom: 'start' },
        { key: 'train_departure_time', label: 'Salida', kind: 'time', half: true },
        { key: 'train_arrival_time', label: 'Llegada', kind: 'time', half: true },
      ],
      more: [
        { key: 'train_class', label: 'Clase', kind: 'text', half: true },
        { key: 'train_passengers', label: 'Pasajeros', kind: 'int', half: true, defaultFrom: 'travelers' },
        { key: 'train_reservation_number', label: '# Reserva', kind: 'text' },
      ],
    },
    dmc: {
      main: [
        { key: 'dmc_name', label: 'DMC', kind: 'text', autoFocus: true },
        { key: 'dmc_destination', label: 'Destino', kind: 'text', half: true },
        { key: 'dmc_date', label: 'Fecha', kind: 'date', dateFrom: 'start', half: true },
        { key: 'dmc_services', label: 'Servicios', kind: 'textarea' },
      ],
      more: [
        { key: 'dmc_passengers', label: 'Pasajeros', kind: 'int', half: true, defaultFrom: 'travelers' },
        { key: 'dmc_reservation_number', label: '# Reserva', kind: 'text', half: true },
      ],
    },
    otro: {
      main: [
        { key: 'other_name', label: 'Nombre', kind: 'text', autoFocus: true },
        { key: 'other_description', label: 'Descripción', kind: 'textarea' },
        { key: 'other_date', label: 'Fecha', kind: 'date', dateFrom: 'start' },
      ],
      more: [],
    },
  };
  return F[type] || F.otro;
}

// Campo de proveedor/consolidador que depende del tipo (bloque común de ServiceForm)
export function providerFieldFor(type, form, cat) {
  if (type === 'hotel') return { key: 'reserved_by', label: 'Reservado por (programa)', options: cat.reservedBy };
  if (type === 'vuelo') return { key: 'flight_consolidator', label: 'Consolidador', options: cat.flightConsolidators[form.booked_by] || [], locked: form.booked_by === 'montecito' };
  if (type === 'crucero') return { key: 'cruise_provider', label: 'Proveedor de crucero', options: cat.cruiseProviders };
  if (type === 'tren') return { key: 'train_provider', label: 'Proveedor de tren', options: cat.trainProviders };
  return null;
}
