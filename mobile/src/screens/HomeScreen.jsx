// Inicio — dashboard personal de la agente.
// Los números se calculan con las MISMAS reglas que src/pages/Dashboard.jsx
// (ver @m/shared/logic/dashboard.js) y Commissions.jsx (commissions.js).
import { can } from '@m/lib/mode';
import { useChecklistActions } from '@m/data/checklist';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Plus, UserPlus, Plane, CalendarDays, ChevronRight, AlertTriangle, PlaneTakeoff, BellRing, CircleDollarSign } from 'lucide-react';
import { Screen, Section, Stat, List, Row, Card, Skeleton, ErrorState, Pill, IconButton, Empty, CheckButton } from '@m/components/ui';
import { useAgent, useMySoldTrips, useMyTrips, useMyClients, useMyServices, useMyClientPayments, useMySupplierPayments, useMyUserRecord, useMyTripReminders } from '@m/data/queries';
import { periodStats, periodLabel, availableYears, MONTHS, clientsWithBalance, upcomingSupplierPayments, upcomingDepartures, activeTrips, accountBalance } from '@m/shared/logic/dashboard';
import { commissionSummary, agentRatePct } from '@m/shared/logic/commissions';
import { money, moneyShort, fmtRange, relDays, fmtDate } from '@m/lib/format';
import { TIMELINE_THRESHOLD_DAYS, TIMELINE_REMINDERS } from '@/components/utils/reminderTemplate';
import { parseLocalDate } from '@/components/utils/dateHelpers';
import { usePush } from '@m/lib/push';
import { differenceInDays } from 'date-fns';

const EMPTY = [];

export default function HomeScreen() {
  const { agent } = useAgent();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  const soldQ = useMySoldTrips();
  const tripsQ = useMyTrips();
  const clientsQ = useMyClients();
  const servicesQ = useMyServices();
  const cpQ = useMyClientPayments();
  const spQ = useMySupplierPayments();
  const remQ = useMyTripReminders();
  const { data: userRecord } = useMyUserRecord();
  const checklist = useChecklistActions();

  const soldTrips = soldQ.data ?? EMPTY;
  const trips = tripsQ.data ?? EMPTY;
  const clients = clientsQ.data ?? EMPTY;
  const services = servicesQ.data ?? EMPTY;
  const clientPayments = cpQ.data ?? EMPTY;
  const supplierPayments = spQ.data ?? EMPTY;

  const stats = useMemo(() => periodStats({ soldTrips, trips, clients, year, month }), [soldTrips, trips, clients, year, month]);
  const years = useMemo(() => availableYears(soldTrips, trips, clients), [soldTrips, trips, clients]);
  const ratePct = agentRatePct(userRecord);
  const comm = useMemo(() => commissionSummary(services, soldTrips, ratePct), [services, soldTrips, ratePct]);
  const balances = useMemo(() => clientsWithBalance({ soldTrips, services, clientPayments, supplierPayments }), [soldTrips, services, clientPayments, supplierPayments]);
  const dueSupplier = useMemo(() => upcomingSupplierPayments(services, soldTrips), [services, soldTrips]);
  const departures = useMemo(() => upcomingDepartures(soldTrips, 4), [soldTrips]);
  const active = useMemo(() => activeTrips(soldTrips), [soldTrips]);
  const account = useMemo(() => accountBalance({ soldTrips, clientPayments, supplierPayments }), [soldTrips, clientPayments, supplierPayments]);
  const pendingReminders = useMemo(() => dueReminders(remQ.data || [], soldTrips), [remQ.data, soldTrips]);
  const openQuotes = trips.filter((t) => !['vendido', 'perdido'].includes(t.stage)).length;
  const totalBalance = balances.reduce((s, b) => s + b.balance, 0);

  const loading = soldQ.isLoading || tripsQ.isLoading;
  const error = soldQ.error || tripsQ.error || clientsQ.error;
  const greeting = now.getHours() < 12 ? 'Buenos días' : now.getHours() < 19 ? 'Buenas tardes' : 'Buenas noches';

  return (
    <Screen
      title={`${greeting}${agent?.first_name ? `, ${agent.first_name}` : ''}`}
      subtitle={fmtDate(now, "EEEE d 'de' MMMM")}
      actions={<IconButton icon={Sparkles} label="Pregúntale a tu CRM" to="/ask" className="text-gold" />}
    >
      {error ? <ErrorState error={error} onRetry={() => { soldQ.refetch(); tripsQ.refetch(); clientsQ.refetch(); }} /> : null}

      <PushPrompt />

      {/* Accesos rápidos */}
      <div className="grid grid-cols-4 gap-2">
        {!can('reservations') ? (
          <>
            <Quick to="/clientes" icon={UserPlus} label="Clientes" primary />
            <Quick to="/viajes" icon={Plane} label="Viajes" />
            <Quick to="/mas/comisiones" icon={Plus} label="Comisiones" />
          </>
        ) : (
          <>
            <Quick to="/reserva/nueva" icon={Plus} label="Reserva" primary />
            <Quick to="/clientes/nuevo" icon={UserPlus} label="Cliente" />
            <Quick to="/viajes/proceso/nuevo" icon={Plane} label="Cotización" />
          </>
        )}
        <Quick to="/agenda" icon={CalendarDays} label="Agenda" />
      </div>

      {/* Periodo */}
      <Section
        title={periodLabel(year, month)}
        action={
          <div className="flex gap-1.5">
            <select value={String(month)} onChange={(e) => setMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))} className="h-8 px-2 rounded-lg bg-white border hairline text-[13px] font-medium" aria-label="Mes">
              <option value="all">Todo el año</option>
              {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-8 px-2 rounded-lg bg-white border hairline text-[13px] font-medium" aria-label="Año">
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        }
      >
        {loading ? (
          <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[92px] rounded-2xl" />)}</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Ventas" value={moneyShort(stats.sales)} hint={`${stats.periodSoldTrips.length} viajes vendidos`} />
            <Stat label="Comisiones" value={moneyShort(stats.commission)} hint="Total de la venta" />
            <Stat label="Cotizaciones nuevas" value={stats.tripsCount} hint={`${openQuotes} abiertas en tu pipeline`} />
            <Stat label="Clientes nuevos" value={stats.clientsCount} hint={`${clients.length} en total`} />
          </div>
        )}
      </Section>

      {/* Mi parte de comisiones */}
      <Section title="Mis comisiones" action={<Link to="/mas/comisiones" className="text-[13px] font-semibold text-nomad">Ver todo</Link>}>
        <Card to="/mas/comisiones" className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[12px] font-medium text-ink-2">Por cobrar ({ratePct}%)</div>
              <div className="text-[26px] font-bold tracking-tight num text-ink">{money(comm.porCobrarTotal)}</div>
            </div>
            <div className="text-right">
              <div className="text-[12px] text-ink-2">Cobradas</div>
              <div className="text-[15px] font-semibold num">{money(comm.cobradasTotal)}</div>
              <div className="text-[12px] text-ink-2 mt-1">Próximas</div>
              <div className="text-[15px] font-semibold num">{money(comm.proximasTotal * comm.RATE)}</div>
            </div>
          </div>
        </Card>
      </Section>

      <div className="lg:grid lg:grid-cols-2 lg:gap-6">
        {/* Viajes activos y próximas salidas */}
        <Section title="Próximas salidas" action={<Link to="/agenda" className="text-[13px] font-semibold text-nomad">Agenda</Link>}>
          {loading ? <Skeleton className="h-40 rounded-2xl" /> : departures.length === 0 && active.length === 0 ? (
            <Card className="p-2"><Empty icon={PlaneTakeoff} title="Sin salidas próximas" text="Cuando vendas un viaje aparecerá aquí." /></Card>
          ) : (
            <List>
              {active.map((t) => (
                <Row key={t.id} to={`/viajes/vendidos/${t.id}`} icon={Plane} iconTone="green" title={t.client_name} subtitle={`${t.destination} · ${fmtRange(t.start_date, t.end_date)}`} right={<Pill tone="green">De viaje</Pill>} />
              ))}
              {departures.map((t) => (
                <Row key={t.id} to={`/viajes/vendidos/${t.id}`} icon={PlaneTakeoff} title={t.client_name} subtitle={`${t.destination} · ${fmtRange(t.start_date, t.end_date)}`} right={<Pill tone={t.daysUntil <= 7 ? 'gold' : 'stone'}>{relDays(t.daysUntil)}</Pill>} />
              ))}
            </List>
          )}
        </Section>

        {/* Pagos pendientes */}
        <Section title="Pagos pendientes">
          <List>
            <Row icon={CircleDollarSign} iconTone="gold" title="Por cobrar a clientes" subtitle={`${balances.length} viajes con saldo`} right={<span className="font-semibold num">{money(totalBalance)}</span>} chevron={false} />
            {balances.slice(0, 3).map((b) => (
              <Row key={b.id} to={`/viajes/vendidos/${b.id}`} title={b.client_name} subtitle={b.destination} right={<span className="text-[14px] font-semibold num text-amber-700">{money(b.balance)}</span>} />
            ))}
            {dueSupplier.slice(0, 3).map((s) => (
              <Row
                key={s.id}
                to={`/viajes/vendidos/${s.sold_trip_id}`}
                icon={AlertTriangle}
                iconTone={s.daysUntilDue < 0 ? 'red' : 'gold'}
                title={s.service_name}
                subtitle={`Pago a proveedor · ${s.trip?.client_name}`}
                right={<Pill tone={s.daysUntilDue < 0 ? 'red' : 'gold'}>{s.daysUntilDue < 0 ? 'Vencido' : relDays(s.daysUntilDue)}</Pill>}
              />
            ))}
          </List>
        </Section>
      </div>

      {/* Recordatorios */}
      <Section title="Recordatorios" action={<Link to="/mas/tareas" className="text-[13px] font-semibold text-nomad">Ver todos</Link>}>
        {pendingReminders.length === 0 ? (
          <Card className="p-4 text-sm text-ink-2">No tienes recordatorios pendientes. ✨</Card>
        ) : (
          <List>
            {pendingReminders.slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center pl-3">
                {can('reminders') ? <CheckButton checked={!!r.completed} busy={checklist.pending === r.id} onToggle={() => checklist.toggleReminder(r)} /> : null}
                <div className="flex-1 min-w-0">
                  <Row to={`/viajes/vendidos/${r.sold_trip_id}`} icon={can('reminders') ? undefined : BellRing} iconTone="violet" title={r.task} subtitle={`${r.trip.client_name} · ${TIMELINE_REMINDERS[r.timeline_period]?.label || r.timeline_period}`} />
                </div>
              </div>
            ))}
          </List>
        )}
      </Section>

      {/* Saldo en cuenta (igual que el CRM) */}
      <Section title="Mi saldo en cuenta">
        <Card className="p-4">
          <div className="text-[26px] font-bold tracking-tight num">{money(account.balance)}</div>
          <p className="text-[12px] text-ink-3 mt-1">Pagos confirmados de clientes menos pagos a proveedores. No incluye lo pagado con la tarjeta del cliente.</p>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div className="rounded-xl bg-emerald-50 p-3"><div className="text-[11px] font-semibold text-emerald-700">Cobrado</div><div className="font-semibold num">{money(account.income)}</div></div>
            <div className="rounded-xl bg-red-50 p-3"><div className="text-[11px] font-semibold text-red-600">Pagado a proveedores</div><div className="font-semibold num">{money(account.expenses)}</div></div>
          </div>
        </Card>
      </Section>

      <Link to="/mas/estadisticas" className="mt-6 flex items-center justify-between px-1 text-[14px] font-semibold text-nomad">
        Ver mis estadísticas <ChevronRight className="w-4 h-4" />
      </Link>
    </Screen>
  );
}

function Quick({ to, icon: Icon, label, primary }) {
  return (
    <Link to={to} className={`pressable flex flex-col items-center justify-center gap-1.5 h-[76px] rounded-2xl border ${primary ? 'bg-nomad border-nomad text-white' : 'bg-white hairline text-nomad'}`}>
      <Icon className="w-6 h-6" strokeWidth={2} />
      <span className={`text-[12px] font-semibold ${primary ? 'text-white' : 'text-ink'}`}>{label}</span>
    </Link>
  );
}

// Misma regla que ActiveReminders del CRM: un recordatorio está "vigente" cuando
// faltan ≤ N días (TIMELINE_THRESHOLD_DAYS) para el inicio del viaje.
function dueReminders(reminders, soldTrips) {
  const map = Object.fromEntries(soldTrips.map((t) => [t.id, t]));
  const today = new Date();
  return reminders
    .filter((r) => !r.completed && map[r.sold_trip_id])
    .map((r) => {
      const trip = map[r.sold_trip_id];
      const start = parseLocalDate(trip.start_date);
      const days = start ? differenceInDays(start, today) : null;
      return { ...r, trip, days };
    })
    .filter((r) => r.days != null && r.days >= 0 && r.days <= (TIMELINE_THRESHOLD_DAYS[r.timeline_period] ?? 0))
    .sort((a, b) => a.days - b.days);
}

// Invitación discreta a activar notificaciones (solo en la app instalada y si aún no decide)
function PushPrompt() {
  const { status, enable } = usePush();
  if (status !== 'prompt') return null;
  return (
    <Card className="p-4 mb-4 flex items-center gap-3">
      <BellRing className="w-6 h-6 text-nomad shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-[14px] font-semibold">Activa tus notificaciones</div>
        <div className="text-[12px] text-ink-2">Pagos por vencer, salidas de clientes y comisiones.</div>
      </div>
      <button onClick={enable} className="h-9 px-3 rounded-lg bg-nomad text-white text-[13px] font-semibold shrink-0">Activar</button>
    </Card>
  );
}
