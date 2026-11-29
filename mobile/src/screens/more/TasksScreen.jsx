// Tareas y recordatorios. Junta en una sola vista:
//   • Tareas personales (tabla `tasks`, ya existente en el CRM; solo columnas comunes)
//   • Fechas límite de pago a proveedores (trip_services.metadata.payment_due_date)
//   • Vencimientos del plan de pagos del cliente (client_payment_plan.due_date)
//   • Recordatorios de viaje pendientes (trip_reminders)
// Fechas de cancelación: hoy no existen en el CRM (ver propuesta en AUDITORIA).
import { can, Writable } from '@m/lib/mode';
import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { differenceInDays } from 'date-fns';
import { Plus, Check, Receipt, CircleDollarSign, BellRing, ListChecks, Info } from 'lucide-react';
import { Screen, Section, Chips, List, Row, Card, Pill, Sheet, Field, TextInput, TextArea, DateInput, Segmented, Button, Skeleton, friendlyError } from '@m/components/ui';
import { useAgent, useMySoldTrips, useMyServices, useMyPaymentPlans, useMyTripReminders, supabaseAPI } from '@m/data/queries';
import { parseLocalDate } from '@/components/utils/dateHelpers';
import { TIMELINE_THRESHOLD_DAYS, TIMELINE_REMINDERS } from '@/components/utils/reminderTemplate';
import { fmtDate, money, relDays } from '@m/lib/format';
import { cn } from '@/lib/utils';

const PRIORITY = { high: { label: 'Alta', tone: 'red', w: 0 }, medium: { label: 'Media', tone: 'gold', w: 1 }, low: { label: 'Baja', tone: 'stone', w: 2 } };

export default function TasksScreen() {
  const qc = useQueryClient();
  const { agent } = useAgent();
  const [filter, setFilter] = useState('pendientes');
  const [newOpen, setNewOpen] = useState(false);
  const { data: soldTrips = [] } = useMySoldTrips();
  const { data: services = [] } = useMyServices();
  const { data: plans = [] } = useMyPaymentPlans();
  const { data: reminders = [] } = useMyTripReminders();
  const tasksQ = useQuery({
    queryKey: ['tasks', agent?.email],
    queryFn: () => supabaseAPI.entities.Task.filter({ created_by: agent.email }),
    enabled: !!agent?.email,
  });

  const toggleTask = useMutation({
    mutationFn: (t) => supabaseAPI.entities.Task.update(t.id, { completed: !t.completed }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
    onError: (e) => toast.error(friendlyError(e)),
  });
  const toggleReminder = useMutation({
    mutationFn: (r) => supabaseAPI.entities.TripReminder.update(r.id, { completed: !r.completed }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['myTripReminders'] }); qc.invalidateQueries({ queryKey: ['tripReminders'] }); },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const items = useMemo(() => {
    const map = Object.fromEntries(soldTrips.map((t) => [t.id, t]));
    const today = new Date();
    const out = [];
    (tasksQ.data || []).forEach((t) => out.push({ id: `t-${t.id}`, kind: 'tarea', raw: t, title: t.title, sub: t.description, date: t.due_date, done: !!t.completed, priority: t.priority || 'medium' }));
    services.forEach((s) => {
      const due = s.metadata?.payment_due_date;
      const st = s.reservation_status || s.metadata?.reservation_status;
      if (due && map[s.sold_trip_id] && st !== 'cancelado') out.push({ id: `p-${s.id}`, kind: 'proveedor', title: `Pago a proveedor · ${s.service_name}`, sub: map[s.sold_trip_id].client_name, date: due, done: st === 'pagado', amount: s.price, to: `/viajes/vendidos/${s.sold_trip_id}`, priority: 'high' });
    });
    plans.forEach((p) => {
      if (p.due_date && map[p.sold_trip_id]) out.push({ id: `c-${p.id}`, kind: 'cliente', title: `Cobro al cliente · ${map[p.sold_trip_id].client_name}`, sub: `Pagado ${money(p.amount_paid)} de ${money(p.amount_due)}`, date: p.due_date, done: p.status === 'pagado', amount: (p.amount_due || 0) - (p.amount_paid || 0), to: `/viajes/vendidos/${p.sold_trip_id}`, priority: 'high' });
    });
    reminders.forEach((r) => {
      const trip = map[r.sold_trip_id];
      const start = parseLocalDate(trip?.start_date);
      if (!start) return;
      const days = differenceInDays(start, today);
      if (days < 0 || days > (TIMELINE_THRESHOLD_DAYS[r.timeline_period] ?? 0)) return;
      out.push({ id: `r-${r.id}`, kind: 'recordatorio', raw: r, title: r.task, sub: `${trip.client_name} · ${TIMELINE_REMINDERS[r.timeline_period]?.label || ''}`, date: trip.start_date, done: !!r.completed, priority: 'medium' });
    });
    return out
      .map((i) => ({ ...i, days: i.date ? differenceInDays(parseLocalDate(i.date), today) : null }))
      .sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999) || PRIORITY[a.priority]?.w - PRIORITY[b.priority]?.w);
  }, [tasksQ.data, services, plans, reminders, soldTrips]);

  const visible = items.filter((i) => {
    if (filter === 'pendientes') return !i.done;
    if (filter === 'pagos') return !i.done && (i.kind === 'proveedor' || i.kind === 'cliente');
    if (filter === 'tareas') return i.kind === 'tarea';
    if (filter === 'hechas') return i.done;
    return true;
  });
  const overdue = visible.filter((i) => !i.done && i.days != null && i.days < 0);
  const rest = visible.filter((i) => !(i.days != null && i.days < 0 && !i.done));

  const ICON = { tarea: ListChecks, proveedor: Receipt, cliente: CircleDollarSign, recordatorio: BellRing };
  const TONE = { tarea: 'nomad', proveedor: 'gold', cliente: 'violet', recordatorio: 'sky' };

  const renderItem = (i) => {
    const toggle = i.kind === 'tarea' && can('tasks') ? () => toggleTask.mutate(i.raw) : i.kind === 'recordatorio' && can('reminders') ? () => toggleReminder.mutate(i.raw) : null;
    return (
      <div key={i.id} className="flex items-center">
        {toggle ? (
          <button onClick={toggle} className="pl-4 py-3" aria-label="Completar">
            <span className={cn('w-6 h-6 rounded-full border-2 flex items-center justify-center', i.done ? 'bg-nomad border-nomad text-white' : 'border-line')}>{i.done ? <Check className="w-4 h-4" /> : null}</span>
          </button>
        ) : null}
        <div className="flex-1 min-w-0">
          <Row
            to={i.to}
            icon={toggle ? undefined : ICON[i.kind]}
            iconTone={TONE[i.kind]}
            title={<span className={cn(i.done && 'line-through text-ink-3')}>{i.title}</span>}
            subtitle={i.sub}
            right={
              <div className="space-y-1">
                {i.date ? <Pill tone={i.days < 0 && !i.done ? 'red' : i.days <= 7 ? 'gold' : 'stone'}>{i.days < 0 && !i.done ? `Vencido · ${fmtDate(i.date, 'd MMM')}` : relDays(i.days)}</Pill> : null}
                {i.amount ? <div className="text-[12px] font-semibold num">{money(i.amount)}</div> : null}
              </div>
            }
            chevron={!!i.to}
          />
        </div>
      </div>
    );
  };

  return (
    <Screen title="Tareas y recordatorios" back="/mas" actions={<Writable cap="tasks"><Button size="sm" onClick={() => setNewOpen(true)}><Plus className="w-4 h-4" /> Tarea</Button></Writable>}>
      <Chips value={filter} onChange={setFilter} options={[{ value: 'pendientes', label: 'Pendientes' }, { value: 'pagos', label: 'Pagos' }, { value: 'tareas', label: 'Mis tareas' }, { value: 'hechas', label: 'Completadas' }, { value: 'todo', label: 'Todo' }]} />
      {tasksQ.isLoading ? <Skeleton className="h-40 mt-4" /> : null}
      {overdue.length ? (
        <Section title={`Vencidos (${overdue.length})`}>
          <List>{overdue.map(renderItem)}</List>
        </Section>
      ) : null}
      <Section title="Próximos">
        {rest.length === 0 ? <Card className="p-4 text-sm text-ink-2">Nada pendiente por aquí. ✨</Card> : <List>{rest.map(renderItem)}</List>}
      </Section>
      <p className="text-[12px] text-ink-3 mt-4 px-1 flex gap-1.5"><Info className="w-4 h-4 shrink-0" /> Las fechas de cancelación aún no se registran en el CRM; están propuestas como mejora.</p>
      <NewTaskSheet open={newOpen} onClose={() => setNewOpen(false)} agent={agent} />
    </Screen>
  );
}

function NewTaskSheet({ open, onClose, agent }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ title: '', description: '', due_date: '', priority: 'medium' });
  const create = useMutation({
    mutationFn: () => supabaseAPI.entities.Task.create({ title: f.title.trim(), description: f.description || null, due_date: f.due_date || null, priority: f.priority, completed: false, created_by: agent.email }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      toast.success('Tarea creada');
      setF({ title: '', description: '', due_date: '', priority: 'medium' });
      onClose();
    },
    onError: (e) => toast.error(`No se pudo crear la tarea. ${friendlyError(e)}`),
  });
  return (
    <Sheet open={open} onClose={onClose} title="Nueva tarea" footer={<Button block size="lg" className="my-2" disabled={!f.title.trim()} loading={create.isPending} onClick={() => create.mutate()}>Crear tarea</Button>}>
      <div className="space-y-4 pb-2">
        <Field label="¿Qué hay que hacer?" required><TextInput autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Llamar a…" /></Field>
        <Field label="Detalle"><TextArea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Fecha límite"><DateInput value={f.due_date} onChange={(v) => setF({ ...f, due_date: v })} /></Field>
        <Field label="Prioridad"><Segmented value={f.priority} onChange={(v) => setF({ ...f, priority: v })} options={[{ value: 'low', label: 'Baja' }, { value: 'medium', label: 'Media' }, { value: 'high', label: 'Alta' }]} /></Field>
      </div>
    </Sheet>
  );
}
