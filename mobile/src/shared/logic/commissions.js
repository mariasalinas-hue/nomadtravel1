// Lógica de comisiones del agente — COPIA FIEL de src/pages/Commissions.jsx.
//
// En el CRM esta lógica está escrita DENTRO del componente (no exportada), por eso
// aquí se replica sin cambios en funciones puras. Si se modifica en el CRM, hay que
// reflejarlo aquí (ver mobile/docs/SINCRONIZACION.md → "Lógica replicada").
// Propuesta a futuro: mover estas funciones a un módulo compartido en src/ y que
// ambas apps las importen (cambio de 1 archivo en el CRM, requiere autorización).
import { parseLocalDate } from '@/components/utils/dateHelpers';

// Commissions.jsx:52 — rate es fracción (0.5 = 50%)
export const AGENT_RATE = 0.5;

// Commissions.jsx:66 — niveles del split del agente (informativo)
export const TIERS = [
  { threshold: 0, rate: 50, label: 'Base' },
  { threshold: 75000, rate: 55, label: '$75,000' },
];

// Commissions.jsx:54 — reparto de la comisión de un servicio
export const splitFor = (service, rate = AGENT_RATE) => {
  const bookedBy = service.booked_by || service.metadata?.booked_by;
  const commission = service.commission || 0;
  const agent = commission * rate;
  if (bookedBy === 'montecito') {
    const montecito = commission * 0.15;
    return { agent, nomad: Math.max(0, commission - agent - montecito), montecito, bookedBy };
  }
  return { agent, nomad: Math.max(0, commission - agent), montecito: 0, bookedBy };
};

// Commissions.jsx:174 — % real del agente (de su ficha en users.metadata)
export const agentRatePct = (userRecord) => Number(userRecord?.metadata?.agent_commission_rate) || 50;

// Commissions.jsx:302 — ¿el viaje ya terminó?
export const tripEnded = (trip, today = startOfToday()) => {
  if (!trip) return false;
  const ref = trip.end_date || trip.start_date;
  const d = parseLocalDate(ref);
  return d ? d < today : false;
};

export function startOfToday() {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return t;
}

// Commissions.jsx:319 — etapa del ciclo de vida de cada comisión (vista agente)
export const bucketOf = (service, tripsMap, today = startOfToday()) => {
  if (service.paid_to_agent) return 'cobradas';
  if (service.commission_paid) return 'confirmadas'; // admin confirmó que la agencia recibió
  if (service.paid_to_agency) return 'pagadas_agencia'; // el agente reportó, falta confirmar
  return tripEnded(tripsMap[service.sold_trip_id], today) ? 'por_cobrar' : 'proximas';
};

// Etiquetas de etapa tal como se muestran al agente en el CRM
export const BUCKETS = [
  { key: 'proximas', label: 'Próximas', hint: 'El viaje aún no termina' },
  { key: 'por_cobrar', label: 'Por cobrar', hint: 'El viaje terminó; reporta cuando el proveedor pague' },
  { key: 'pagadas_agencia', label: 'Pagadas a agencia', hint: 'Reportaste el pago; falta que admin confirme' },
  { key: 'confirmadas', label: 'Confirmadas', hint: 'Admin confirmó; pendiente de pagarte' },
  { key: 'cobradas', label: 'Cobradas', hint: 'Ya se te pagó' },
];

// Commissions.jsx:233 — resumen financiero por viaje (saldo en cuenta)
export function tripFinancials(allServices, clientPayments, supplierPayments) {
  const map = {};
  const ensure = (id) => (map[id] = map[id] || { gross: 0, net: 0, unclassified: 0, clientIn: 0, nomadOut: 0 });

  allServices.forEach((s) => {
    if (!(s.commission > 0)) return;
    const e = ensure(s.sold_trip_id);
    if (s.payment_type === 'neto') e.net += s.commission;
    else if (s.payment_type === 'bruto') e.gross += s.commission;
    else e.unclassified += s.commission;
  });
  clientPayments.forEach((p) => {
    if (p.method === 'tarjeta_cliente') return; // no pasa por Nomad
    ensure(p.sold_trip_id).clientIn += p.amount_usd_fixed || p.amount || 0;
  });
  supplierPayments.forEach((p) => {
    if (p.method === 'tarjeta_cliente') return; // pagado con tarjeta del cliente, no sale de Nomad
    ensure(p.sold_trip_id).nomadOut += p.amount || 0;
  });

  Object.values(map).forEach((e) => {
    e.saldo = e.clientIn - e.nomadOut;
  });
  return map;
}

// Commissions.jsx:322-362 — clasificación + totales del agente
export function commissionSummary(allServices, soldTrips, ratePct, today = startOfToday()) {
  const RATE = ratePct / 100;
  const tripsMap = soldTrips.reduce((acc, t) => ((acc[t.id] = t), acc), {});
  const commissionServices = allServices.filter((s) => (s.commission || 0) > 0);
  const buckets = { proximas: [], por_cobrar: [], pagadas_agencia: [], confirmadas: [], cobradas: [] };
  commissionServices.forEach((s) => buckets[bucketOf(s, tripsMap, today)].push(s));

  const sumCommission = (list) => list.reduce((sum, s) => sum + (s.commission || 0), 0);
  const totalComisiones = sumCommission(commissionServices);
  const cobradasTotal = sumCommission(buckets.cobradas) * RATE;
  const currentTier = [...TIERS].reverse().find((t) => cobradasTotal >= t.threshold) || TIERS[0];
  const nextTier = TIERS.find((t) => t.threshold > cobradasTotal);

  return {
    RATE,
    tripsMap,
    buckets,
    commissionServices,
    totalComisiones,
    miParteTotal: totalComisiones * RATE,
    porCobrarTotal: (sumCommission(buckets.por_cobrar) + sumCommission(buckets.pagadas_agencia) + sumCommission(buckets.confirmadas)) * RATE,
    cobradasTotal,
    proximasTotal: sumCommission(buckets.proximas),
    porCobrarNeto: sumCommission(buckets.por_cobrar.filter((s) => s.payment_type === 'neto')) * RATE,
    porCobrarBruto: sumCommission(buckets.por_cobrar.filter((s) => s.payment_type !== 'neto')) * RATE,
    currentTier,
    nextTier,
    sumCommission,
  };
}

// Payload de Commissions.jsx:markPaidToAgency (el agente reporta que el proveedor pagó)
export const paidToAgencyPatch = (service) => ({
  paid_to_agency: true,
  paid_to_agency_date: service.paid_to_agency_date || new Date().toISOString().split('T')[0],
});
export const undoPaidToAgencyPatch = () => ({ paid_to_agency: false, paid_to_agency_date: null });
