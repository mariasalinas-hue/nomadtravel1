// Agenda: vista mensual y vista de agenda con salidas, regresos, fechas límite de pago
// a proveedores y vencimientos del plan de pagos del cliente (fechas existentes en el CRM).
import React, { useMemo, useState } from 'react';
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, addMonths, format, isToday } from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, PlaneTakeoff, PlaneLanding, CircleDollarSign, Receipt, Plane, CalendarDays, CalendarHeart } from 'lucide-react';
import { Screen, Segmented, List, Row, Empty, Skeleton, Pill } from '@m/components/ui';
import { useMySoldTrips, useMyTrips, useMyServices, useMyPaymentPlans } from '@m/data/queries';
import { useTeamEvents } from '@m/data/events';
import { parseLocalDate } from '@/components/utils/dateHelpers';
import { fmtDate, money } from '@m/lib/format';
import { cn } from '@/lib/utils';

const KINDS = {
  salida: { label: 'Salida', icon: PlaneTakeoff, tone: 'nomad', dot: 'bg-nomad' },
  regreso: { label: 'Regreso', icon: PlaneLanding, tone: 'sky', dot: 'bg-sky-500' },
  pago_proveedor: { label: 'Pago a proveedor', icon: Receipt, tone: 'gold', dot: 'bg-amber-500' },
  pago_cliente: { label: 'Pago de cliente', icon: CircleDollarSign, tone: 'violet', dot: 'bg-violet-500' },
  cotizacion: { label: 'Cotización', icon: Plane, tone: 'stone', dot: 'bg-stone-400' },
  evento: { label: 'Evento del equipo', icon: CalendarHeart, tone: 'rose', dot: 'bg-rose-500' },
};

const ymd = (d) => format(d, 'yyyy-MM-dd');

export default function AgendaScreen() {
  const [view, setView] = useState('mes');
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());
  const soldQ = useMySoldTrips();
  const tripsQ = useMyTrips();
  const teamQ = useTeamEvents();
  const servicesQ = useMyServices();
  const plansQ = useMyPaymentPlans();

  const events = useMemo(() => {
    const out = [];
    const sold = soldQ.data || [];
    const map = Object.fromEntries(sold.map((t) => [t.id, t]));
    sold.forEach((t) => {
      if (t.start_date) out.push({ id: `s-${t.id}`, date: t.start_date, kind: 'salida', title: t.client_name, sub: t.destination, to: `/viajes/vendidos/${t.id}` });
      if (t.end_date) out.push({ id: `r-${t.id}`, date: t.end_date, kind: 'regreso', title: t.client_name, sub: t.destination, to: `/viajes/vendidos/${t.id}` });
    });
    (servicesQ.data || []).forEach((s) => {
      const due = s.metadata?.payment_due_date;
      const st = s.reservation_status || s.metadata?.reservation_status;
      if (due && st !== 'pagado' && st !== 'cancelado' && map[s.sold_trip_id]) {
        out.push({ id: `p-${s.id}`, date: due, kind: 'pago_proveedor', title: s.service_name, sub: map[s.sold_trip_id].client_name, amount: s.price, to: `/viajes/vendidos/${s.sold_trip_id}` });
      }
    });
    (plansQ.data || []).forEach((p) => {
      if (p.due_date && p.status !== 'pagado' && map[p.sold_trip_id]) {
        out.push({ id: `c-${p.id}`, date: p.due_date, kind: 'pago_cliente', title: map[p.sold_trip_id].client_name, sub: 'Vence pago del plan', amount: (p.amount_due || 0) - (p.amount_paid || 0), to: `/viajes/vendidos/${p.sold_trip_id}` });
      }
    });
    (tripsQ.data || []).filter((t) => !['vendido', 'perdido'].includes(t.stage) && t.start_date).forEach((t) => {
      out.push({ id: `q-${t.id}`, date: t.start_date, kind: 'cotizacion', title: t.client_name, sub: `${t.destination || ''} · cotizando`, to: `/viajes/proceso/${t.id}` });
    });
    // Eventos del equipo a los que la agente va (o aún no responde)
    (teamQ.data || []).filter((e) => !e.is_cancelled && e.my_status !== 'rechazada').forEach((e) => {
      const d = new Date(e.starts_at);
      out.push({ id: `e-${e.id}`, date: format(d, 'yyyy-MM-dd'), kind: 'evento', title: e.title, sub: `${format(d, 'HH:mm')}${e.location ? ` · ${e.location}` : ''}${e.my_status === 'pendiente' ? ' · por responder' : ''}`, to: '/mas/eventos' });
    });
    return out.map((e) => ({ ...e, d: parseLocalDate(e.date) })).filter((e) => e.d).sort((a, b) => a.d - b.d);
  }, [soldQ.data, tripsQ.data, servicesQ.data, plansQ.data, teamQ.data]);

  const byDay = useMemo(() => {
    const m = {};
    events.forEach((e) => { (m[ymd(e.d)] = m[ymd(e.d)] || []).push(e); });
    return m;
  }, [events]);

  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) });
  const dayEvents = byDay[ymd(selected)] || [];
  const upcoming = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return events.filter((e) => e.d >= t).slice(0, 60);
  }, [events]);

  const loading = soldQ.isLoading;

  return (
    <Screen title="Agenda">
      <Segmented value={view} onChange={setView} options={[{ value: 'mes', label: 'Mes' }, { value: 'agenda', label: 'Agenda' }]} />

      {view === 'mes' ? (
        <div className="lg:grid lg:grid-cols-[1fr_360px] lg:gap-6">
          <div className="mt-4 bg-white rounded-2xl border hairline shadow-card p-3">
            <div className="flex items-center justify-between mb-2">
              <button onClick={() => setMonth((m) => addMonths(m, -1))} className="h-10 w-10 rounded-full flex items-center justify-center text-nomad active:bg-nomad-50" aria-label="Mes anterior"><ChevronLeft className="w-5 h-5" /></button>
              <button onClick={() => { setMonth(startOfMonth(new Date())); setSelected(new Date()); }} className="text-[16px] font-semibold capitalize">{format(month, 'MMMM yyyy', { locale: es })}</button>
              <button onClick={() => setMonth((m) => addMonths(m, 1))} className="h-10 w-10 rounded-full flex items-center justify-center text-nomad active:bg-nomad-50" aria-label="Mes siguiente"><ChevronRight className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-ink-3 mb-1">
              {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <div key={i}>{d}</div>)}
            </div>
            {loading ? <Skeleton className="h-64" /> : (
              <div className="grid grid-cols-7 gap-y-1">
                {days.map((d) => {
                  const evs = byDay[ymd(d)] || [];
                  const sel = isSameDay(d, selected);
                  return (
                    <button key={d.toISOString()} onClick={() => setSelected(d)} className={cn('h-12 lg:h-16 flex flex-col items-center justify-start pt-1.5 rounded-xl', !isSameMonth(d, month) && 'opacity-35', sel && 'bg-nomad text-white')}>
                      <span className={cn('text-[14px] font-semibold w-7 h-7 flex items-center justify-center rounded-full', isToday(d) && !sel && 'text-nomad ring-1 ring-nomad')}>{format(d, 'd')}</span>
                      <span className="flex gap-0.5 mt-0.5">
                        {[...new Set(evs.map((e) => e.kind))].slice(0, 3).map((k) => <span key={k} className={cn('w-1.5 h-1.5 rounded-full', sel ? 'bg-white' : KINDS[k].dot)} />)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-3 px-1">
              {Object.entries(KINDS).map(([k, v]) => <span key={k} className="flex items-center gap-1 text-[11px] text-ink-2"><span className={cn('w-2 h-2 rounded-full', v.dot)} />{v.label}</span>)}
            </div>
          </div>

          <div className="mt-4">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-ink-3 mb-2 px-1 capitalize">{format(selected, "EEEE d 'de' MMMM", { locale: es })}</h2>
            {dayEvents.length === 0 ? <div className="bg-white rounded-2xl border hairline p-4 text-sm text-ink-2">Nada programado este día.</div> : <EventList events={dayEvents} />}
          </div>
        </div>
      ) : (
        <div className="mt-4">
          {loading ? <Skeleton className="h-64" /> : upcoming.length === 0 ? <Empty icon={CalendarDays} title="Sin fechas próximas" /> : (
            Object.entries(upcoming.reduce((acc, e) => { (acc[ymd(e.d)] = acc[ymd(e.d)] || []).push(e); return acc; }, {})).map(([day, evs]) => (
              <div key={day} className="mb-4">
                <h2 className="text-[13px] font-semibold text-ink-2 mb-2 px-1 capitalize">{fmtDate(day, "EEEE d 'de' MMMM")}</h2>
                <EventList events={evs} />
              </div>
            ))
          )}
        </div>
      )}
    </Screen>
  );
}

function EventList({ events }) {
  return (
    <List>
      {events.map((e) => {
        const K = KINDS[e.kind];
        return <Row key={e.id} to={e.to} icon={K.icon} iconTone={K.tone} title={e.title} subtitle={e.sub} right={e.amount ? <span className="text-[13px] font-semibold num">{money(e.amount)}</span> : <Pill tone={K.tone}>{K.label}</Pill>} />;
      })}
    </List>
  );
}
