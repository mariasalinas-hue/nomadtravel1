// Cálculos del Dashboard del agente — COPIA FIEL de src/pages/Dashboard.jsx (líneas ~110-235)
// y de src/components/dashboard/UpcomingPayments.jsx. En el CRM viven dentro del
// componente; aquí se exponen como funciones puras para la app móvil.
import { isPast, differenceInDays } from 'date-fns';
import { parseLocalDate } from '@/components/utils/dateHelpers';

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// Dashboard.jsx:117 — mes: 0-11 o 'all'
export function isInPeriod(dateValue, year, month) {
  if (!dateValue) return false;
  const d = new Date(dateValue);
  if (isNaN(d.getTime())) return false;
  if (d.getFullYear() !== year) return false;
  if (month !== 'all' && d.getMonth() !== month) return false;
  return true;
}

export const periodLabel = (year, month) => (month === 'all' ? `Todo ${year}` : `${MONTHS[month]} ${year}`);

// Dashboard.jsx:106 — años seleccionables (de los datos + año actual)
export function availableYears(...lists) {
  const years = new Set([new Date().getFullYear()]);
  lists.flat().forEach((r) => {
    if (!r?.created_date) return;
    const y = new Date(r.created_date).getFullYear();
    if (!isNaN(y)) years.add(y);
  });
  return Array.from(years).sort((a, b) => b - a);
}

// Dashboard.jsx:131-134 — tarjetas del periodo
export function periodStats({ soldTrips, trips, clients, year, month }) {
  const periodSoldTrips = soldTrips.filter((t) => isInPeriod(t.created_date, year, month));
  return {
    periodSoldTrips,
    sales: periodSoldTrips.reduce((sum, t) => sum + (t.total_price || 0), 0),
    commission: periodSoldTrips.reduce((sum, t) => sum + (t.total_commission || 0), 0),
    tripsCount: trips.filter((t) => isInPeriod(t.created_date, year, month)).length,
    clientsCount: clients.filter((c) => isInPeriod(c.created_date, year, month)).length,
  };
}

// Dashboard.jsx:137 — clientes con saldo por cobrar
export function clientsWithBalance({ soldTrips, services, clientPayments, supplierPayments }) {
  return soldTrips
    .map((trip) => {
      const paid = clientPayments.filter((p) => p.sold_trip_id === trip.id).reduce((sum, p) => sum + (p.amount_usd_fixed || p.amount || 0), 0);
      const supplierPaid = supplierPayments.filter((p) => p.sold_trip_id === trip.id).reduce((sum, p) => sum + (p.amount || 0), 0);
      const totalServices = services.filter((s) => s.sold_trip_id === trip.id).reduce((sum, s) => sum + (s.price || 0), 0);
      const rawBalance = totalServices - paid;
      const balance = Math.abs(rawBalance) < 2 ? 0 : rawBalance;
      return balance > 0 ? { ...trip, balance, clientPayments: paid, supplierPayments: supplierPaid, totalServices } : null;
    })
    .filter(Boolean);
}

// Dashboard.jsx:167 — viajes terminados con comisión NETA pendiente
export function finishedTripsWithNetCommissions({ soldTrips, services, supplierPayments }) {
  return soldTrips
    .filter((trip) => {
      if (!trip.end_date) return false;
      const endDate = parseLocalDate(trip.end_date);
      return endDate && !isNaN(endDate.getTime()) && isPast(endDate);
    })
    .map((trip) => {
      const clientBalance = (trip.total_paid_by_client || 0) - (trip.total_price || 0);
      const tripServices = services.filter((s) => s.sold_trip_id === trip.id);
      const sp = supplierPayments.filter((p) => p.sold_trip_id === trip.id);
      const netCommissionsPending = tripServices.reduce((sum, service) => {
        const hasNetoPayment = sp.some((p) => p.trip_service_id === service.id && p.payment_type === 'neto');
        if (!service.paid_to_agent && hasNetoPayment) return sum + (service.commission || 0) * 0.5;
        return sum;
      }, 0);
      if (netCommissionsPending > 0) {
        return { ...trip, clientBalance, netCommissionsPending, status: clientBalance >= netCommissionsPending ? 'ready' : 'review' };
      }
      return null;
    })
    .filter(Boolean);
}

// Dashboard.jsx:215 — "Mi saldo en cuenta" (pagos confirmados, sin tarjeta del cliente)
export function accountBalance({ soldTrips, clientPayments, supplierPayments }) {
  const ids = new Set(soldTrips.map((t) => t.id));
  const income = clientPayments.filter((p) => p.confirmed === true && ids.has(p.sold_trip_id)).reduce((s, p) => s + (p.amount || 0), 0);
  const expenses = supplierPayments
    .filter((p) => p.confirmed === true && p.method !== 'tarjeta_cliente' && ids.has(p.sold_trip_id))
    .reduce((s, p) => s + (p.amount || 0), 0);
  return { income, expenses, balance: income - expenses };
}

// UpcomingPayments.jsx — pagos a proveedor que vencen en ≤ 30 días (no pagados)
export function upcomingSupplierPayments(services, soldTrips) {
  const tripsMap = Object.fromEntries(soldTrips.map((t) => [t.id, t]));
  const today = new Date();
  return services
    .map((s) => ({ ...s, ...(s.metadata || {}), id: s.id, price: s.price, commission: s.commission }))
    .filter((s) => s.payment_due_date && s.reservation_status !== 'pagado' && s.reservation_status !== 'cancelado' && tripsMap[s.sold_trip_id])
    .map((s) => ({ ...s, trip: tripsMap[s.sold_trip_id], daysUntilDue: differenceInDays(parseLocalDate(s.payment_due_date), today) }))
    .filter((s) => s.daysUntilDue <= 30)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

// Próximas salidas (viajes vendidos que inician hoy o después)
export function upcomingDepartures(soldTrips, limit = 5) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return soldTrips
    .map((t) => ({ ...t, _start: parseLocalDate(t.start_date) }))
    .filter((t) => t._start && t._start >= today)
    .sort((a, b) => a._start - b._start)
    .slice(0, limit)
    .map((t) => ({ ...t, daysUntil: differenceInDays(t._start, today) }));
}

// Viajes activos: en curso hoy
export function activeTrips(soldTrips) {
  const today = new Date();
  return soldTrips.filter((t) => {
    const s = parseLocalDate(t.start_date);
    const e = parseLocalDate(t.end_date) || s;
    return s && e && s <= today && e >= new Date(today.getFullYear(), today.getMonth(), today.getDate());
  });
}
