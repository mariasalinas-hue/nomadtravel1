// Eventos del equipo: invitaciones (comidas, juntas, capacitaciones) con recordatorios push.
import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, MapPin, Clock, Check, X, CalendarHeart, Users, BellRing } from 'lucide-react';
import { Screen, Section, Card, Button, Sheet, Field, TextInput, TextArea, DateTimeInput, Pill, Avatar, Empty, ListSkeleton, ErrorState, SearchBar, friendlyError } from '@m/components/ui';
import { useTeamEvents, useTeamAgents, useTeamEventActions, REMINDER_OPTIONS } from '@m/data/events';
import { fmtDate } from '@m/lib/format';
import { cn } from '@/lib/utils';

const STATUS = { aceptada: { label: 'Va', tone: 'green' }, pendiente: { label: 'Pendiente', tone: 'gold' }, rechazada: { label: 'No va', tone: 'stone' } };
const when = (iso) => {
  const d = new Date(iso);
  return `${fmtDate(d, "EEE d 'de' MMM")} · ${d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`;
};
const remindersText = (hours = []) =>
  hours.length ? hours.map((h) => REMINDER_OPTIONS.find((o) => o.hours === h)?.label || `${h} h antes`).join(', ') : 'Sin recordatorios';

export default function EventsScreen() {
  const { data: events = [], isLoading, error, refetch } = useTeamEvents();
  const { respond, cancel } = useTeamEventActions();
  const [newOpen, setNewOpen] = useState(false);
  const [busy, setBusy] = useState(null);

  const now = Date.now();
  const active = events.filter((e) => !e.is_cancelled && Date.parse(e.starts_at) > now - 3 * 3600e3);
  const pending = active.filter((e) => e.my_status === 'pendiente');
  const going = active.filter((e) => e.my_status === 'aceptada');
  const declined = active.filter((e) => e.my_status === 'rechazada');

  const answer = async (e, status) => {
    setBusy(`${e.id}:${status}`);
    try {
      await respond.mutateAsync({ event_id: e.id, status });
      toast.success(status === 'aceptada' ? '¡Confirmado! Te recordaremos antes del evento.' : 'Respuesta enviada');
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const renderEvent = (e) => {
    const going = e.attendees.filter((a) => a.status === 'aceptada');
    const waiting = e.attendees.filter((a) => a.status === 'pendiente');
    return (
      <Card key={e.id} className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[16px] font-semibold">{e.title}</div>
            <div className="text-[13px] text-ink-2 mt-1 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {when(e.starts_at)}</div>
            {e.location ? <div className="text-[13px] text-ink-2 mt-0.5 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {e.location}</div> : null}
          </div>
          <Pill tone={STATUS[e.my_status]?.tone}>{e.is_owner ? 'Organizas' : STATUS[e.my_status]?.label}</Pill>
        </div>
        {e.description ? <p className="text-[13px] text-ink mt-2">{e.description}</p> : null}

        <div className="flex items-center gap-2 mt-3">
          <div className="flex -space-x-2">
            {going.slice(0, 5).map((a) => <Avatar key={a.agent_email} name={a.full_name} size={28} className="ring-2 ring-white" />)}
          </div>
          <span className="text-[12px] text-ink-2">{going.length} va{going.length === 1 ? '' : 'n'}{waiting.length ? ` · ${waiting.length} sin responder` : ''}</span>
        </div>
        <details className="mt-2">
          <summary className="text-[12px] font-semibold text-nomad cursor-pointer">Ver invitadas</summary>
          <div className="mt-2 space-y-1.5">
            {e.attendees.map((a) => (
              <div key={a.agent_email} className="flex items-center justify-between text-[13px]">
                <span>{a.full_name}{a.agent_email === e.created_by ? ' (organiza)' : ''}</span>
                <Pill tone={STATUS[a.status]?.tone}>{STATUS[a.status]?.label}</Pill>
              </div>
            ))}
          </div>
        </details>
        <p className="text-[11px] text-ink-3 mt-2 flex items-center gap-1"><BellRing className="w-3 h-3" /> {remindersText(e.reminder_hours)}{e.is_owner ? '' : ` · organiza ${e.creator_name}`}</p>

        {!e.is_owner ? (
          <div className="grid grid-cols-2 gap-2 mt-3">
            <Button variant={e.my_status === 'aceptada' ? 'primary' : 'secondary'} loading={busy === `${e.id}:aceptada`} onClick={() => answer(e, 'aceptada')}><Check className="w-4 h-4" /> Voy</Button>
            <Button variant={e.my_status === 'rechazada' ? 'danger' : 'outline'} loading={busy === `${e.id}:rechazada`} onClick={() => answer(e, 'rechazada')}><X className="w-4 h-4" /> No puedo</Button>
          </div>
        ) : (
          <Button variant="ghost" size="sm" className="mt-2 text-red-600" loading={cancel.isPending} onClick={() => cancel.mutate(e.id, { onSuccess: () => toast.success('Evento cancelado; se avisó a las invitadas') })}>Cancelar evento</Button>
        )}
      </Card>
    );
  };

  return (
    <Screen title="Eventos del equipo" back="/mas" actions={<Button size="sm" onClick={() => setNewOpen(true)}><Plus className="w-4 h-4" /> Evento</Button>}>
      <p className="text-[13px] text-ink-2 px-1 -mt-1">Invita a tus compañeras a comidas, juntas o capacitaciones. Quienes acepten reciben recordatorios en su celular.</p>
      {error ? <div className="mt-3"><ErrorState error={error} onRetry={refetch} /></div> : isLoading ? <div className="mt-4"><ListSkeleton rows={3} /></div> : active.length === 0 ? (
        <Empty icon={CalendarHeart} title="Sin eventos próximos" text="Crea uno e invita al equipo." action={<Button onClick={() => setNewOpen(true)}><Plus className="w-4 h-4" /> Nuevo evento</Button>} />
      ) : (
        <>
          {pending.length ? <Section title={`Por responder (${pending.length})`}><div className="space-y-3">{pending.map(renderEvent)}</div></Section> : null}
          {going.length ? <Section title="Voy a ir"><div className="space-y-3">{going.map(renderEvent)}</div></Section> : null}
          {declined.length ? <Section title="No voy"><div className="space-y-3 opacity-70">{declined.map(renderEvent)}</div></Section> : null}
        </>
      )}
      <NewEventSheet open={newOpen} onClose={() => setNewOpen(false)} />
    </Screen>
  );
}

function NewEventSheet({ open, onClose }) {
  const { data: agents = [], isLoading } = useTeamAgents(open);
  const { create } = useTeamEventActions();
  const empty = { title: '', starts_at: '', location: '', description: '', invitees: [], reminder_hours: [168, 24, 2] };
  const [f, setF] = useState(empty);
  const [q, setQ] = useState('');
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (k, v) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));
  const list = useMemo(() => agents.filter((a) => !q || `${a.full_name} ${a.email}`.toLowerCase().includes(q.toLowerCase())), [agents, q]);

  const startsAtIso = f.starts_at ? new Date(f.starts_at).toISOString() : null;
  const valid = f.title.trim() && startsAtIso && Date.parse(startsAtIso) > Date.now() && f.invitees.length > 0;

  const submit = async () => {
    try {
      await create.mutateAsync({ ...f, title: f.title.trim(), starts_at: startsAtIso });
      toast.success(`Invitación enviada a ${f.invitees.length} persona${f.invitees.length > 1 ? 's' : ''}`);
      setF(empty);
      onClose();
    } catch (err) {
      toast.error(`No se pudo crear el evento. ${friendlyError(err)}`);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Nuevo evento" footer={<Button block size="lg" className="my-2" disabled={!valid} loading={create.isPending} onClick={submit}>Crear e invitar{f.invitees.length ? ` (${f.invitees.length})` : ''}</Button>}>
      <div className="space-y-4 pb-2">
        <Field label="¿Qué es?" required><TextInput value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Comida de equipo" autoFocus /></Field>
        <Field label="Fecha y hora" required hint={f.starts_at && Date.parse(f.starts_at) <= Date.now() ? 'La fecha debe ser futura' : undefined}>
          <DateTimeInput value={f.starts_at} onChange={(v) => set('starts_at', v || '')} />
        </Field>
        <Field label="Lugar"><TextInput value={f.location} onChange={(e) => set('location', e.target.value)} placeholder="Restaurante, oficina, Zoom…" /></Field>
        <Field label="Detalles"><TextArea value={f.description} onChange={(e) => set('description', e.target.value)} rows={2} /></Field>

        <div>
          <div className="text-[13px] font-medium text-ink-2 mb-1.5">Recordar a quienes acepten</div>
          <div className="flex flex-wrap gap-2">
            {REMINDER_OPTIONS.map((o) => (
              <button key={o.hours} type="button" onClick={() => toggle('reminder_hours', o.hours)} className={cn('h-9 px-3 rounded-full text-[13px] font-semibold border', f.reminder_hours.includes(o.hours) ? 'bg-nomad text-white border-nomad' : 'bg-white hairline text-ink-2')}>{o.label}</button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[13px] font-medium text-ink-2 flex items-center gap-1.5"><Users className="w-4 h-4" /> Invitar <span className="text-red-500">*</span></div>
            <button type="button" className="text-[13px] font-semibold text-nomad" onClick={() => set('invitees', f.invitees.length === agents.length ? [] : agents.map((a) => a.email))}>
              {f.invitees.length === agents.length && agents.length ? 'Quitar todas' : 'Todo el equipo'}
            </button>
          </div>
          {agents.length > 8 ? <SearchBar value={q} onChange={setQ} placeholder="Buscar compañera" /> : null}
          <div className="mt-2 divide-y divide-line border hairline rounded-xl bg-white">
            {isLoading ? <p className="p-3 text-sm text-ink-3">Cargando equipo…</p> : list.map((a) => (
              <button key={a.email} type="button" onClick={() => toggle('invitees', a.email)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left active:bg-nomad-50">
                <Avatar name={a.full_name} size={32} />
                <span className="flex-1 text-[14px]">{a.full_name}</span>
                <span className={cn('w-6 h-6 rounded-full border-2 flex items-center justify-center', f.invitees.includes(a.email) ? 'bg-nomad border-nomad text-white' : 'border-line')}>
                  {f.invitees.includes(a.email) ? <Check className="w-4 h-4" /> : null}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
