// Tareas y recordatorios. Junta en una sola vista:
//   • Tareas personales (tabla `tasks`, ya existente en el CRM; solo columnas comunes)
//   • Fechas límite de pago a proveedores (trip_services.metadata.payment_due_date)
//   • Vencimientos del plan de pagos del cliente (client_payment_plan.due_date)
//   • Recordatorios de viaje pendientes (trip_reminders)
// Fechas de cancelación: hoy no existen en el CRM (ver propuesta en AUDITORIA).
import { can, Writable } from '@m/lib/mode';
import { useLocalDone, useChecklistActions } from '@m/data/checklist';
import { bucketOf, splitFor, agentRatePct } from '@m/shared/logic/commissions';
import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { differenceInDays } from 'date-fns';
import { Plus, Info } from 'lucide-react';
import { Screen, Section, Chips, List, Row, Card, Pill, Sheet, Field, TextInput, TextArea, DateInput, Segmented, Button, Skeleton, CheckButton, friendlyError } from '@m/components/ui';
import { useAgent, useMySoldTrips, useMyServices, useMyPaymentPlans, useMyTripReminders, useMyUserRecord, supabaseAPI } from '@m/data/queries';
import { parseLocalDate } from '@/components/utils/dateHelpers';
import { TIMELINE_THRESHOLD_DAYS, TIMELINE_REMINDERS } from '@/components/utils/reminderTemplate';
import { fmtDate, money, relDays } from '@m/lib/format';
import { cn } from '@/lib/utils';

const PRIORITY = { high: { label: 'Alta', tone: 'red', w: 0 }, medium: { label: 'Media', tone: 'gold', w: 1 }, low: { label: 'Baja', tone: 'stone', w: 2 } };

export default function TasksScreen() {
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

  const { data: userRecord } = useMyUserRecord();
  const rate = agentRatePct(userRecord) / 100;
  const local = useLocalDone();
  const actions = useChecklistActions();

  const items = useMemo(() => {
    const map = Object.fromEntries(soldTrips.map((t) => [t.id, t]));
    const today = new Date();
    const out = [];
    (tasksQ.data || []).forEach((t) => out.push({ id: `t-${t.id}`, kind: 'tarea', raw: t, title: t.title, sub: t.description, date: t.due_date, done: !!t.completed, priority: t.priority || 'medium' }));
    services.forEach((s) => {
      const due = s.metadata?.payment_due_date;
      const st = s.reservation_status || s.metadata?.reservation_status;
      if (due && map[s.sold_trip_id] && st !== 'cancelado') out.push({ id: `p-${s.id}`, kind: 'proveedor', title: `Pago a proveedor · ${s.service_name}`, sub: map[s.sold_trip_id].client_name, date: due, done: st === 'pagado' || local.isDone(`p-${s.id}`), localOnly: st !== 'pagado', amount: s.price, to: `/viajes/vendidos/${s.sold_trip_id}`, priority: 'high' });
    });
    plans.forEach((p) => {
      if (p.due_date && map[p.sold_trip_id]) out.push({ id: `c-${p.id}`, kind: 'cliente', title: `Cobro al cliente · ${map[p.sold_trip_id].client_name}`, sub: `Pagado ${money(p.amount_paid)} de ${money(p.amount_due)}`, date: p.due_date, done: p.status === 'pagado' || local.isDone(`c-${p.id}`), localOnly: p.status !== 'pagado', amount: (p.amount_due || 0) - (p.amount_paid || 0), to: `/viajes/vendidos/${p.sold_trip_id}`, priority: 'high' });
    });
    // Comisiones por cobrar (viaje terminado) → palomear = "el proveedor pagó a la agencia"
    services.forEach((s) => {
      if (!((s.commission || 0) > 0)) return;
      const b = bucketOf(s, map);
      if (b !== 'por_cobrar' && b !== 'pagadas_agencia') return;
      const trip = map[s.sold_trip_id];
      out.push({ id: `k-${s.id}`, kind: 'comision', raw: s, title: s.service_name, sub: `${b === 'pagadas_agencia' ? 'Reportada: el proveedor pagó' : 'Comisión por cobrar'} · ${trip?.client_name || ''}`, date: trip?.end_date || trip?.start_date, done: b === 'pagadas_agencia', amount: splitFor(s, rate).agent, priority: 'medium' });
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
  }, [tasksQ.data, services, plans, reminders, soldTrips, local, rate]);

  const visible = items.filter((i) => {
    if (filter === 'pendientes') return !i.done;
    if (filter === 'pagos') return !i.done && (i.kind === 'proveedor' || i.kind === 'cliente');
    if (filter === 'tareas') return i.kind === 'tarea';
    if (filter === 'comisiones') return i.kind === 'comision' && !i.done;
    if (filter === 'hechas') return i.done;
    return true;
  });
  // Las comisiones por cobrar siempre son de viajes ya terminados: no cuentan como "vencidas"
  const isOverdue = (i) => !i.done && i.kind !== 'comision' && i.days != null && i.days < 0;
  const overdue = visible.filter(isOverdue);
  const rest = visible.filter((i) => !isOverdue(i));


  // Qué hace la palomita según el tipo de pendiente
  const toggleFor = (i) => {
    if (i.kind === 'tarea') return can('tasks') ? () => actions.toggleTask(i.raw) : null;
    if (i.kind === 'recordatorio') return can('reminders') ? () => actions.toggleReminder(i.raw) : null;
    if (i.kind === 'comision') return can('commissionReport') ? () => actions.toggleCommission(i.raw) : null;
    if (i.localOnly) return () => local.toggle(i.id); // pagos: marca personal en este celular
    return null;
  };

  const renderItem = (i) => {
    const toggle = toggleFor(i);
    return (
      <div key={i.id} className="flex items-center pl-3">
        {toggle ? (
          <CheckButton checked={i.done} onToggle={toggle} busy={actions.pending === i.raw?.id} label={i.done ? 'Marcar como pendiente' : 'Marcar como hecho'} />
        ) : (
          <span className="w-10 shrink-0" />
        )}
        <div className="flex-1 min-w-0">
          <Row
            to={i.to}
            className="pl-1"
            title={<span className={cn(i.done && 'line-through text-ink-3')}>{i.title}</span>}
            subtitle={i.done && i.localOnly && local.isDone(i.id) ? 'Marcado como hecho en este celular · el pago se registra en el CRM' : i.sub}
            right={
              <div className="space-y-1">
                {i.kind === 'comision' && !i.done ? <Pill tone="green">Por cobrar</Pill> : i.date && !i.done ? <Pill tone={i.days < 0 ? 'red' : i.days <= 7 ? 'gold' : 'stone'}>{i.days < 0 ? `Vencido · ${fmtDate(i.date, 'd MMM')}` : relDays(i.days)}</Pill> : null}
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
      <Chips value={filter} onChange={setFilter} options={[{ value: 'pendientes', label: 'Pendientes' }, { value: 'pagos', label: 'Pagos' }, { value: 'comisiones', label: 'Comisiones' }, { value: 'tareas', label: 'Mis tareas' }, { value: 'hechas', label: 'Hechas' }, { value: 'todo', label: 'Todo' }]} />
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
