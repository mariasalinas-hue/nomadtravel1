// Alta / edición de viaje en proceso (cotización). Reglas de TripForm.jsx + Trips.jsx.
import React, { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Screen, Field, TextInput, NumberInput, DateInput, SelectInput, TextArea, Button, Card, friendlyError } from '@m/components/ui';
import { ClientPicker, CountryPicker } from '@m/components/Pickers';
import { useMyClients, useMyTrips, useMySoldTrips, useAgent, supabaseAPI } from '@m/data/queries';
import { STAGES, validateTrip, buildTripPayload, soldTripFromTrip } from '@m/shared/logic/trips';
import { useDraft } from '@m/lib/useDraft';

const EMPTY = { client_id: '', trip_name: '', destination: '', start_date: '', end_date: '', travelers: '2', budget: '', stage: 'nuevo', notes: '', lost_reason: '', mood: '' };

export default function TripFormScreen() {
  const { id } = useParams();
  const { data: trips = [], isLoading } = useMyTrips();
  const existing = id ? trips.find((t) => t.id === id) : null;
  if (id && isLoading) return <Screen title="Editar cotización" back />;
  return <TripForm key={existing?.id || 'new'} existing={existing} />;
}

function TripForm({ existing }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const { agent } = useAgent();
  const { data: clients = [] } = useMyClients();
  const { data: soldTrips = [] } = useMySoldTrips();
  const initial = useMemo(
    () =>
      existing
        ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, existing[k] ?? EMPTY[k]])), travelers: String(existing.travelers ?? 1), budget: existing.budget ?? '', metadata: existing.metadata }
        : { ...EMPTY, client_id: params.get('cliente') || '' },
    [existing, params]
  );
  const [form, setForm, draft] = useDraft(existing ? `trip:${existing.id}` : 'trip:new', initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));

  const submit = async () => {
    if (saving) return;
    const client = clients.find((c) => c.id === form.client_id);
    const payload = buildTripPayload(form, client);
    // Cotización con varios clientes (creada en el CRM): si no se cambió el cliente principal,
    // se conservan todos sus clientes tal cual (la app solo edita el principal).
    if (existing && form.client_id === existing.client_id && (existing.metadata?.client_ids?.length || 0) > 1) {
      payload.client_name = existing.client_name;
      payload.metadata = { ...payload.metadata, clients: existing.metadata.clients, client_ids: existing.metadata.client_ids };
    }
    const e = validateTrip({ ...payload, client_id: form.client_id });
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(Object.values(e)[0]);
      return;
    }
    setSaving(true);
    try {
      const becomesSold = payload.stage === 'vendido' && existing?.stage !== 'vendido';
      let tripId = existing?.id;
      let soldId = null;
      if (existing) {
        // Mismo orden que Trips.jsx al editar: primero se crea el viaje vendido y luego se actualiza la cotización
        if (becomesSold) {
          const already = soldTrips.find((s) => s.trip_id === existing.id);
          soldId = already?.id || (await supabaseAPI.entities.SoldTrip.create({ ...soldTripFromTrip(existing.id, payload), created_by: agent.email })).id;
        }
        await supabaseAPI.entities.Trip.update(existing.id, payload);
      } else {
        // Mismo orden que Trips.jsx al crear: primero la cotización y luego (si ya es "vendido") su viaje vendido
        tripId = (await supabaseAPI.entities.Trip.create({ ...payload, created_by: agent.email })).id;
        if (becomesSold) soldId = (await supabaseAPI.entities.SoldTrip.create({ ...soldTripFromTrip(tripId, payload), created_by: agent.email })).id;
      }
      draft.clear();
      qc.invalidateQueries({ queryKey: ['trips'] });
      qc.invalidateQueries({ queryKey: ['soldTrips'] });
      toast.success(soldId ? '¡Viaje vendido! Ahora captura sus reservaciones.' : existing ? 'Cotización actualizada' : 'Cotización creada');
      navigate(soldId ? `/viajes/vendidos/${soldId}` : `/viajes/proceso/${tripId}`, { replace: true });
    } catch (err) {
      toast.error(`No se pudo guardar. ${friendlyError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title={existing ? 'Editar cotización' : 'Nueva cotización'}
      back
      footer={
        <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t hairline px-4 pt-3" style={{ paddingBottom: 'max(var(--sab), 12px)' }}>
          <Button block size="lg" loading={saving} onClick={submit}>{existing ? 'Guardar cambios' : 'Crear cotización'}</Button>
        </div>
      }
    >
      {draft.restored && !existing ? (
        <Card className="p-3 mb-3 flex items-center justify-between text-[13px]">
          <span className="text-ink-2">Recuperamos un borrador sin guardar.</span>
          <button className="font-semibold text-nomad" onClick={draft.discard}>Descartar</button>
        </Card>
      ) : null}
      <div className="space-y-4">
        <Field label="Cliente" required error={errors.client_id}><ClientPicker clients={clients} value={form.client_id} onChange={(id) => set('client_id')(id)} error={errors.client_id} /></Field>
        <Field label="Nombre del viaje"><TextInput value={form.trip_name} onChange={set('trip_name')} placeholder="Ej. Luna de miel en Grecia" /></Field>
        <Field label="Destino" required error={errors.destination}><CountryPicker value={form.destination} onChange={set('destination')} error={errors.destination} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Salida" required error={errors.start_date}><DateInput value={form.start_date} onChange={set('start_date')} error={errors.start_date} /></Field>
          <Field label="Regreso" error={errors.end_date}><DateInput value={form.end_date} onChange={set('end_date')} min={form.start_date || undefined} error={errors.end_date} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Viajeros"><NumberInput decimals={false} value={form.travelers} onChange={set('travelers')} /></Field>
          <Field label="Presupuesto (USD)"><NumberInput prefix="$" value={form.budget} onChange={set('budget')} /></Field>
        </div>
        <Field label="Etapa" error={errors.stage}><SelectInput value={form.stage} onChange={(v) => set('stage')(v || 'nuevo')} options={STAGES.map((s) => ({ value: s.key, label: s.label }))} /></Field>
        {form.stage === 'perdido' ? (
          <Field label="Motivo de pérdida" required error={errors.lost_reason}><TextInput value={form.lost_reason || ''} onChange={set('lost_reason')} error={errors.lost_reason} /></Field>
        ) : null}
        <Field label="Notas / solicitud del cliente"><TextArea value={form.notes} onChange={set('notes')} rows={4} /></Field>
      </div>
    </Screen>
  );
}
