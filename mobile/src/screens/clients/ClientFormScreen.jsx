// Alta / edición de cliente. Mismos campos y reglas que ClientForm.jsx + Clients.jsx:
// nombre, apellido y correo obligatorios; birth_date vacío -> null; created_by = agente.
// Extra móvil: aviso de posible duplicado (mismo correo, teléfono o nombre) y borrador local.
import React, { useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Trash2, UserPlus, AlertTriangle } from 'lucide-react';
import { Screen, Section, Field, TextInput, DateInput, SelectInput, TextArea, Button, Card, friendlyError } from '@m/components/ui';
import { useMyClients, useEntityMutation } from '@m/data/queries';
import { clientFullName } from '@m/shared/logic/trips';
import { useDraft } from '@m/lib/useDraft';

const SOURCES = [
  { value: 'referido', label: 'Referido' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'otro', label: 'Otro' },
];
const EMPTY = { first_name: '', last_name: '', email: '', phone: '', birth_date: '', source: '', notes: '', companions: [] };
const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const digits = (s) => String(s || '').replace(/\D/g, '').slice(-10);

export default function ClientFormScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: clients = [], isLoading } = useMyClients();
  const existing = id ? clients.find((c) => c.id === id) : null;
  const { create, update } = useEntityMutation('Client', { invalidate: ['clients'] });

  if (id && isLoading) return <Screen title="Editar cliente" back />;
  return (
    <ClientForm
      key={existing?.id || 'new'}
      existing={existing}
      clients={clients}
      saving={create.isPending || update.isPending}
      onSave={async (data) => {
        const cleaned = { ...data, birth_date: data.birth_date || null };
        if (existing) {
          await update.mutateAsync({ id: existing.id, data: cleaned });
          return existing.id;
        }
        const row = await create.mutateAsync(cleaned);
        return row.id;
      }}
      onDone={(newId) => navigate(`/clientes/${newId}`, { replace: true })}
    />
  );
}

function ClientForm({ existing, clients, onSave, onDone, saving }) {
  const initial = useMemo(
    () => (existing ? { ...EMPTY, ...pick(existing), companions: Array.isArray(existing.companions) ? existing.companions : [] } : EMPTY),
    [existing]
  );
  const [form, setForm, draft] = useDraft(existing ? `client:${existing.id}` : 'client:new', initial);
  const [errors, setErrors] = useState({});
  const [dupAck, setDupAck] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));

  const duplicate = useMemo(() => {
    if (existing) return null;
    const em = norm(form.email);
    const ph = digits(form.phone);
    const nm = norm(`${form.first_name} ${form.last_name}`);
    return clients.find((c) => (em && norm(c.email) === em) || (ph.length >= 8 && digits(c.phone) === ph) || (nm.length > 3 && norm(clientFullName(c)) === nm)) || null;
  }, [clients, existing, form.email, form.phone, form.first_name, form.last_name]);

  const submit = async () => {
    const e = {};
    if (!form.first_name.trim()) e.first_name = 'Obligatorio';
    if (!form.last_name.trim()) e.last_name = 'Obligatorio';
    if (!form.email.trim()) e.email = 'Obligatorio';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Correo no válido';
    setErrors(e);
    if (Object.keys(e).length) return;
    if (duplicate && !dupAck) {
      toast.warning('Parece que este cliente ya existe. Revisa el aviso antes de continuar.');
      return;
    }
    try {
      const payload = { ...form, email: form.email.trim(), first_name: form.first_name.trim(), last_name: form.last_name.trim() };
      const newId = await onSave(payload);
      draft.clear();
      toast.success(existing ? 'Cliente actualizado' : 'Cliente creado');
      onDone(newId);
    } catch (err) {
      toast.error(`No se pudo guardar. ${friendlyError(err)}`);
    }
  };

  const setCompanion = (i, k, v) => setForm((f) => ({ ...f, companions: f.companions.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));

  return (
    <Screen
      title={existing ? 'Editar cliente' : 'Nuevo cliente'}
      back
      footer={
        <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t hairline px-4 pt-3 lg:static" style={{ paddingBottom: 'max(var(--sab), 12px)' }}>
          <Button block size="lg" loading={saving} onClick={submit}>{existing ? 'Guardar cambios' : 'Crear cliente'}</Button>
        </div>
      }
    >
      {draft.restored && !existing ? (
        <Card className="p-3 mb-3 flex items-center justify-between text-[13px]">
          <span className="text-ink-2">Recuperamos un borrador sin guardar.</span>
          <button className="font-semibold text-nomad" onClick={draft.discard}>Descartar</button>
        </Card>
      ) : null}

      {duplicate && (
        <Card className="p-4 mb-3 border-amber-200 bg-amber-50">
          <div className="flex gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="text-[13px] text-amber-900">
              <p className="font-semibold">Posible cliente duplicado</p>
              <p className="mt-0.5">Ya tienes a <strong>{clientFullName(duplicate)}</strong> ({duplicate.email || duplicate.phone}).</p>
              <div className="flex gap-3 mt-2">
                <Link to={`/clientes/${duplicate.id}`} className="font-semibold text-nomad">Abrir existente</Link>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={dupAck} onChange={(e) => setDupAck(e.target.checked)} /> Es otra persona</label>
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre" required error={errors.first_name}><TextInput value={form.first_name} onChange={set('first_name')} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" error={errors.first_name} /></Field>
          <Field label="Apellidos" required error={errors.last_name}><TextInput value={form.last_name} onChange={set('last_name')} autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" error={errors.last_name} /></Field>
        </div>
        <Field label="Correo" required error={errors.email}><TextInput type="email" inputMode="email" autoCapitalize="off" autoCorrect="off" value={form.email} onChange={set('email')} error={errors.email} /></Field>
        <Field label="WhatsApp / teléfono"><TextInput type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="+52 55 1234 5678" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha de nacimiento"><DateInput value={form.birth_date} onChange={set('birth_date')} /></Field>
          <Field label="¿Cómo nos conoció?"><SelectInput value={form.source} onChange={set('source')} options={SOURCES} /></Field>
        </div>
        <Field label="Notas"><TextArea value={form.notes} onChange={set('notes')} placeholder="Preferencias, ocasión especial…" /></Field>
      </div>

      <Section title="Familiares y acompañantes" action={<Button size="sm" variant="ghost" onClick={() => setForm((f) => ({ ...f, companions: [...f.companions, { first_name: '', last_name: '', relationship: '', birth_date: '' }] }))}><UserPlus className="w-4 h-4" /> Agregar</Button>}>
        {form.companions.length === 0 ? <Card className="p-4 text-sm text-ink-2">Sin acompañantes.</Card> : null}
        <div className="space-y-3">
          {form.companions.map((c, i) => (
            <Card key={i} className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nombre"><TextInput value={c.first_name || ''} onChange={(e) => setCompanion(i, 'first_name', e.target.value)} autoCapitalize="words" /></Field>
                <Field label="Apellidos"><TextInput value={c.last_name || ''} onChange={(e) => setCompanion(i, 'last_name', e.target.value)} autoCapitalize="words" /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Parentesco"><TextInput value={c.relationship || ''} onChange={(e) => setCompanion(i, 'relationship', e.target.value)} placeholder="Esposa, hijo…" /></Field>
                <Field label="Nacimiento"><DateInput value={c.birth_date} onChange={(v) => setCompanion(i, 'birth_date', v)} /></Field>
              </div>
              <button className="text-[13px] font-semibold text-red-600 flex items-center gap-1" onClick={() => setForm((f) => ({ ...f, companions: f.companions.filter((_, j) => j !== i) }))}>
                <Trash2 className="w-4 h-4" /> Quitar
              </button>
            </Card>
          ))}
        </div>
      </Section>
    </Screen>
  );
}

const pick = (c) => ({
  first_name: c.first_name || '', last_name: c.last_name || '', email: c.email || '', phone: c.phone || '',
  birth_date: c.birth_date || '', source: c.source || '', notes: c.notes || '',
});
