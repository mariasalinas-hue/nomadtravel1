// Detalle de viaje vendido. Reutiliza DIRECTAMENTE los hooks del CRM:
//   useTripData     → mismas consultas y "aplanado" de metadata
//   useTripMetrics  → mismos totales, saldo y alertas de pago
//   useTripMutations→ mismas escrituras + recálculo de totales (soldTripRecalculations)
import { can, Writable } from '@m/lib/mode';
import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, AlertTriangle, Pencil, Copy, Ban, Users, BellRing, Check, CreditCard, Receipt } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Screen, Card, List, Row, Pill, KeyValue, Empty, Skeleton, Button, Sheet, Avatar, IconBadge, friendlyError } from '@m/components/ui';
import { useAgent, useMyUserRecord, useMyClients } from '@m/data/queries';
import { useTripData } from '@/pages/SoldTripDetail/hooks/useTripData';
import { useTripMetrics } from '@/pages/SoldTripDetail/hooks/useTripMetrics';
import { useTripMutations } from '@/pages/SoldTripDetail/hooks/useTripMutations';
import { SERVICE_ICONS, SERVICE_LABELS, STATUS_CONFIG } from '@/pages/SoldTripDetail/constants/serviceConstants';
import { TIMELINE_REMINDERS, TIMELINE_ORDER } from '@/components/utils/reminderTemplate';
import { CLIENT_PAYMENT_METHODS, SUPPLIER_PAYMENT_METHODS } from '@/config/paymentMethods';
import { splitFor, agentRatePct } from '@m/shared/logic/commissions';
import { money, fmtRange, fmtDate, relDays } from '@m/lib/format';
import { clientFullName } from '@m/shared/logic/trips';
import { cn } from '@/lib/utils';

const RES_STATUS = { reservado: { label: 'Reservado', tone: 'sky' }, parcial: { label: 'Pago parcial', tone: 'gold' }, pagado: { label: 'Pagado', tone: 'green' }, cancelado: { label: 'Cancelado', tone: 'red' } };
const methodLabel = (list, v) => list.find((m) => m.value === v)?.label || v || '—';

export default function SoldTripDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { agent } = useAgent();
  const { data: userRecord } = useMyUserRecord();
  const { data: clients = [] } = useMyClients();
  const data = useTripData(id);
  const { soldTrip, tripLoading, services, clientPayments, supplierPayments, paymentPlan = [], tripReminders = [] } = data;
  const metrics = useTripMetrics(soldTrip, services, clientPayments, supplierPayments);
  const mutations = useTripMutations(id, services, clientPayments, supplierPayments);
  const [tab, setTab] = useState('servicios');
  const [openService, setOpenService] = useState(null);
  const rate = agentRatePct(userRecord) / 100;

  const myShare = useMemo(() => services.filter((s) => (s.reservation_status || s.metadata?.reservation_status) !== 'cancelado').reduce((sum, s) => sum + splitFor(s, rate).agent, 0), [services, rate]);

  if (tripLoading) return <Screen title="Viaje" back="/viajes?tab=vendidos"><Skeleton className="h-48 mt-2" /></Screen>;
  // Defensa en la interfaz: solo la agente dueña ve el viaje (ver AUDITORIA: falta RLS en backend).
  if (!soldTrip || soldTrip.is_deleted || (agent?.email && soldTrip.created_by !== agent.email)) {
    return <Screen title="Viaje" back="/viajes?tab=vendidos"><Empty title="Viaje no encontrado" text="Puede que se haya eliminado o que no te corresponda." /></Screen>;
  }

  const client = clients.find((c) => c.id === soldTrip.client_id);
  const st = STATUS_CONFIG[soldTrip.status];
  const sortedServices = [...services].sort((a, b) => String(a.start_date || '').localeCompare(String(b.start_date || '')));

  const toggleReminder = async (r) => {
    try {
      await mutations.updateReminderMutation.mutateAsync({ id: r.id, data: { completed: !r.completed } });
      qc.invalidateQueries({ queryKey: ['myTripReminders'] });
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const cancelService = async (s) => {
    try {
      await mutations.updateServiceMutation.mutateAsync({ id: s.id, data: { reservation_status: 'cancelado', metadata: { ...(s.metadata || {}), reservation_status: 'cancelado' } } });
      toast.success('Servicio cancelado; totales recalculados');
      setOpenService(null);
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  return (
    <Screen title={soldTrip.metadata?.trip_name || soldTrip.destination} back="/viajes?tab=vendidos">
      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[22px] font-bold tracking-tight truncate">{soldTrip.metadata?.trip_name || soldTrip.destination}</h2>
            <p className="text-sm text-ink-2">{soldTrip.destination} · {fmtRange(soldTrip.start_date, soldTrip.end_date)}</p>
            <p className="text-[12px] text-ink-3 mt-1">
              {metrics?.isTripPast ? 'Viaje iniciado' : `Sale ${relDays(metrics?.daysUntilTrip ?? 0).toLowerCase()}`} · {soldTrip.travelers || soldTrip.num_adults} viajeros
            </p>
          </div>
          {st ? <Pill tone={soldTrip.status === 'pagado' ? 'green' : soldTrip.status === 'parcial' ? 'sky' : 'gold'}>{st.label}</Pill> : null}
        </div>

        {/* Resumen financiero (useTripMetrics) */}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <Fin label="Total del viaje" value={money(metrics?.totalServices)} />
          <Fin label="Pagado por cliente" value={money(metrics?.totalClientPaid)} />
          <Fin label="Saldo por cobrar" value={money(metrics?.clientBalance)} tone={metrics?.clientBalance > 0 ? 'gold' : undefined} />
          <Fin label={`Mi comisión (${Math.round(rate * 100)}%)`} value={money(myShare)} hint={`Total ${money(metrics?.totalCommissions)}`} />
        </div>
        <div className="mt-3 h-2 rounded-full bg-line overflow-hidden"><div className="h-full bg-nomad rounded-full" style={{ width: `${Math.min(100, metrics?.paymentProgress || 0)}%` }} /></div>
        <p className="text-[11px] text-ink-3 mt-1">{metrics?.paymentProgress || 0}% cobrado</p>
      </Card>

      {metrics?.pendingPaymentAlerts?.length ? (
        <Card className="p-4 mt-3 border-amber-200 bg-amber-50">
          <div className="flex items-center gap-2 font-semibold text-amber-900 text-[14px]"><AlertTriangle className="w-4 h-4" /> Pagos a proveedor próximos</div>
          <div className="mt-2 space-y-1.5">
            {metrics.pendingPaymentAlerts.map((s) => (
              <div key={s.id} className="flex justify-between text-[13px] text-amber-900">
                <span className="truncate">{s.service_name}</span>
                <span className="font-semibold shrink-0 ml-2">{s.isOverdue ? 'Vencido' : relDays(s.daysUntilDue)} · {fmtDate(s.payment_due_date, 'd MMM')}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Writable cap="reservations">
        <Button block size="lg" className="mt-4" onClick={() => navigate(`/reserva/nueva?viaje=${soldTrip.id}`)}>
          <Plus className="w-5 h-5" /> Agregar reservación
        </Button>
      </Writable>

      <div className="flex gap-1 mt-5 overflow-x-auto no-scrollbar -mx-4 px-4">
        {[
          ['servicios', `Servicios (${services.length})`],
          ['pagos', 'Pagos'],
          ['recordatorios', 'Recordatorios'],
          ['cliente', 'Cliente'],
        ].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap', tab === k ? 'bg-nomad text-white' : 'bg-white border hairline text-ink-2')}>{l}</button>
        ))}
      </div>

      {tab === 'servicios' && (
        <div className="mt-3">
          {sortedServices.length === 0 ? (
            <Card className="p-2"><Empty title="Sin reservaciones" text="Agrega la primera reservación de este viaje." /></Card>
          ) : (
            <List>
              {sortedServices.map((s) => {
                const rs = RES_STATUS[s.reservation_status || s.metadata?.reservation_status] || RES_STATUS.reservado;
                const Icon = SERVICE_ICONS[s.service_type] || Receipt;
                return (
                  <Row
                    key={s.id}
                    onClick={() => setOpenService(s)}
                    icon={Icon}
                    title={s.service_name}
                    subtitle={`${SERVICE_LABELS[s.service_type] || s.service_type}${s.start_date ? ` · ${fmtDate(s.start_date, 'd MMM')}` : ''}${s.payment_type ? ` · ${s.payment_type.toUpperCase()}` : ''}`}
                    meta={<Pill tone={rs.tone}>{rs.label}</Pill>}
                    right={<div><div className={cn('text-[14px] font-semibold num', rs.tone === 'red' && 'line-through text-ink-3')}>{money(s.total_price)}</div><div className="text-[12px] text-ink-3 num">Com. {money(s.commission)}</div></div>}
                  />
                );
              })}
            </List>
          )}
        </div>
      )}

      {tab === 'pagos' && (
        <div className="mt-3 space-y-5">
          <div>
            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-ink-3 mb-2 px-1">Pagos del cliente</h3>
            {clientPayments.length === 0 ? <Card className="p-4 text-sm text-ink-2">Sin pagos registrados.</Card> : (
              <List>
                {clientPayments.map((p) => (
                  <Row key={p.id} icon={CreditCard} iconTone="green" title={money(p.amount_usd_fixed || p.amount)} subtitle={`${fmtDate(p.date)} · ${methodLabel(CLIENT_PAYMENT_METHODS, p.method)}${p.currency && p.currency !== 'USD' ? ` · ${p.amount_original || p.amount} ${p.currency}` : ''}`} right={<Pill tone={p.confirmed ? 'green' : 'gold'}>{p.confirmed ? 'Confirmado' : 'Reportado'}</Pill>} />
                ))}
              </List>
            )}
          </div>
          {paymentPlan.length ? (
            <div>
              <h3 className="text-[13px] font-semibold uppercase tracking-wider text-ink-3 mb-2 px-1">Plan de pagos</h3>
              <List>
                {[...paymentPlan].sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))).map((p) => (
                  <Row key={p.id} title={money(p.amount_due)} subtitle={`Vence ${fmtDate(p.due_date)} · pagado ${money(p.amount_paid)}`} right={<Pill tone={p.status === 'pagado' ? 'green' : p.status === 'parcial' ? 'sky' : 'gold'}>{STATUS_CONFIG[p.status]?.label || p.status}</Pill>} />
                ))}
              </List>
            </div>
          ) : null}
          <div>
            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-ink-3 mb-2 px-1">Pagos a proveedores</h3>
            {supplierPayments.length === 0 ? <Card className="p-4 text-sm text-ink-2">Sin pagos a proveedores.</Card> : (
              <List>
                {supplierPayments.map((p) => (
                  <Row key={p.id} icon={Receipt} iconTone="stone" title={`${money(p.amount)} · ${p.supplier || ''}`} subtitle={`${fmtDate(p.date)} · ${methodLabel(SUPPLIER_PAYMENT_METHODS, p.method)}${p.payment_type ? ` · ${p.payment_type.toUpperCase()}` : ''}`} right={<Pill tone={p.confirmed ? 'green' : 'gold'}>{p.confirmed ? 'Confirmado' : 'Pendiente'}</Pill>} />
                ))}
              </List>
            )}
          </div>
          <p className="text-[12px] text-ink-3 px-1">El registro de pagos se mantiene en el CRM de escritorio en esta versión.</p>
        </div>
      )}

      {tab === 'recordatorios' && (
        <div className="mt-3 space-y-4">
          {tripReminders.length === 0 ? <Card className="p-4 text-sm text-ink-2">Los recordatorios se generan automáticamente en el CRM cuando se acerca el viaje.</Card> : null}
          {TIMELINE_ORDER.map((period) => {
            const items = tripReminders.filter((r) => r.timeline_period === period);
            if (!items.length) return null;
            return (
              <div key={period}>
                <h3 className="text-[13px] font-semibold text-ink-2 mb-2 px-1">{TIMELINE_REMINDERS[period]?.label}</h3>
                <List>
                  {items.map((r) => (
                    <button key={r.id} disabled={!can('reminders')} onClick={() => toggleReminder(r)} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-nomad-50">
                      <span className={cn('w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0', r.completed ? 'bg-nomad border-nomad text-white' : 'border-line')}>{r.completed ? <Check className="w-4 h-4" /> : null}</span>
                      <span className={cn('text-[14px]', r.completed && 'line-through text-ink-3')}>{r.task}</span>
                    </button>
                  ))}
                </List>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'cliente' && (
        <div className="mt-3">
          {client ? (
            <List>
              <Row to={`/clientes/${client.id}`} leading={<Avatar name={clientFullName(client)} />} title={clientFullName(client)} subtitle={[client.email, client.phone].filter(Boolean).join(' · ')} />
              {(client.companions || []).map((c, i) => (
                <Row key={i} icon={Users} iconTone="stone" title={`${c.first_name || ''} ${c.last_name || ''}`} subtitle={c.relationship} chevron={false} />
              ))}
            </List>
          ) : (
            <Card className="p-4 text-sm text-ink-2">{soldTrip.client_name}</Card>
          )}
          {soldTrip.notes ? <Card className="p-4 mt-3 text-[14px] whitespace-pre-wrap">{soldTrip.notes}</Card> : null}
        </div>
      )}

      <ServiceSheet
        service={openService}
        rate={rate}
        onClose={() => setOpenService(null)}
        onEdit={(s) => navigate(`/reserva/nueva?viaje=${soldTrip.id}&servicio=${s.id}`)}
        onDuplicate={(s) => navigate(`/reserva/nueva?viaje=${soldTrip.id}&copiar=${s.id}`)}
        onCancel={cancelService}
        cancelling={mutations.updateServiceMutation.isPending}
      />
    </Screen>
  );
}

function Fin({ label, value, hint, tone }) {
  return (
    <div className="rounded-xl bg-canvas p-3">
      <div className="text-[11px] font-medium text-ink-2">{label}</div>
      <div className={cn('text-[17px] font-bold num', tone === 'gold' ? 'text-amber-700' : 'text-ink')}>{value}</div>
      {hint ? <div className="text-[11px] text-ink-3 num">{hint}</div> : null}
    </div>
  );
}

const DETAIL_LABELS = {
  hotel_name: 'Hotel', hotel_city: 'Ciudad', check_in: 'Check-in', check_out: 'Check-out', nights: 'Noches', room_type: 'Habitación', num_rooms: 'Habitaciones', meal_plan: 'Plan de alimentos', reserved_by: 'Programa', reservation_number: '# Reserva',
  airline: 'Aerolínea', route: 'Ruta', flight_number: '# Vuelo', flight_date: 'Fecha', flight_class: 'Clase', departure_time: 'Salida', arrival_time: 'Llegada', passengers: 'Pasajeros', flight_reservation_number: '# Reserva', flight_consolidator: 'Consolidador',
  transfer_type: 'Tipo', transfer_origin: 'Origen', transfer_destination: 'Destino', transfer_datetime: 'Fecha y hora', vehicle: 'Vehículo',
  tour_name: 'Tour', tour_city: 'Ciudad', tour_date: 'Fecha', tour_people: 'Personas', tour_duration: 'Duración',
  cruise_line: 'Naviera', cruise_ship: 'Barco', cruise_departure_date: 'Salida', cruise_arrival_date: 'Llegada', cruise_nights: 'Noches', cruise_cabin_type: 'Cabina', cruise_provider: 'Proveedor',
  train_operator: 'Operador', train_route: 'Ruta', train_date: 'Fecha', train_number: '# Tren', train_class: 'Clase',
  dmc_name: 'DMC', dmc_destination: 'Destino', dmc_services: 'Servicios', other_name: 'Nombre', other_description: 'Descripción', other_date: 'Fecha',
  booked_by: 'Reservado por (IATA)', payment_due_date: 'Fecha límite de pago', commission_payment_date: 'Pago de comisión', cancellation_deadline: 'Límite de cancelación',
};

function ServiceSheet({ service: s, rate, onClose, onEdit, onDuplicate, onCancel, cancelling }) {
  if (!s) return null;
  const Icon = SERVICE_ICONS[s.service_type] || Receipt;
  const split = splitFor(s, rate);
  const status = s.reservation_status || s.metadata?.reservation_status;
  const details = Object.entries(DETAIL_LABELS).map(([k, l]) => [l, s[k]]).filter(([, v]) => v != null && v !== '' && v !== 0);
  return (
    <Sheet open={!!s} onClose={onClose} title={SERVICE_LABELS[s.service_type]}>
      <div className="flex items-center gap-3">
        <IconBadge icon={Icon} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{s.service_name}</div>
          <Pill tone={(RES_STATUS[status] || RES_STATUS.reservado).tone}>{(RES_STATUS[status] || RES_STATUS.reservado).label}</Pill>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-4">
        <Fin label="Precio" value={money(s.total_price)} />
        <Fin label={`Comisión ${s.payment_type ? s.payment_type.toUpperCase() : ''}`} value={money(s.commission)} />
        <Fin label="Mi parte" value={money(split.agent)} />
      </div>
      <div className="divide-y divide-line mt-3">
        {details.map(([l, v]) => <KeyValue key={l} label={l} value={/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? fmtDate(v) : String(v)} />)}
        {s.notes ? <KeyValue label="Notas" value={s.notes} /> : null}
      </div>
      <div className={cn('grid grid-cols-3 gap-2 mt-4 mb-2', !can('reservations') && 'hidden')}>
        <Button variant="secondary" onClick={() => onEdit(s)}><Pencil className="w-4 h-4" /> Editar</Button>
        <Button variant="outline" onClick={() => onDuplicate(s)}><Copy className="w-4 h-4" /> Duplicar</Button>
        {status !== 'cancelado' ? <Button variant="danger" loading={cancelling} onClick={() => onCancel(s)}><Ban className="w-4 h-4" /> Cancelar</Button> : <span />}
      </div>
      <p className="text-[11px] text-ink-3 mb-2 flex items-center gap-1"><BellRing className="w-3 h-3" /> Los servicios cancelados no cuentan en los totales (misma regla del CRM).</p>
    </Sheet>
  );
}
