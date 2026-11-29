// Captura de reservaciones — flujo en 5 pasos pensado para el celular:
//   1. Viaje  2. Tipo  3. Detalles  4. Precio y comisión  5. Revisar y guardar
//
// Reglas de negocio idénticas al Corsario (ServiceForm.jsx):
//   • mismas claves/columnas/metadata (buildServicePayload)
//   • mismas validaciones (precio > 0, NETO/BRUTO obligatorio)
//   • nombre del servicio, fechas de inicio/fin (el fee YTC de $5/pax se eliminó por decisión de la dueña)
//   • guardado con useTripMutations → recalcula totales del viaje (soldTripRecalculations)
// Extras móviles (no cambian reglas): autollenado desde el viaje, borrador local,
// aviso de duplicados, recordar las últimas elecciones de agencia/tipo.
import React, { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronDown, Plus, PlaneTakeoff, Check, AlertTriangle, Pencil, Info, RefreshCw } from 'lucide-react';
import { Screen, Card, List, Row, Field, NumberInput, DateInput, SelectInput, TextArea, Button, SearchBar, Segmented, Sheet, Pill, Spinner, KeyValue, friendlyError } from '@m/components/ui';
import { ClientPicker, CountryPicker } from '@m/components/Pickers';
import { useAgent, useMySoldTrips, useMyClients, useMyUserRecord, supabaseAPI } from '@m/data/queries';
import { useTripData } from '@/pages/SoldTripDetail/hooks/useTripData';
import { useTripMutations } from '@/pages/SoldTripDetail/hooks/useTripMutations';
import { useServiceDropdownOptions } from '@/hooks/useServiceDropdownOptions';
import { SERVICE_TYPES, BOOKED_BY, CURRENCIES, TYPE_META, RESERVATION_STATUSES, buildCatalogs, fieldsFor, providerFieldFor } from './serviceSchema';
import FieldRenderer from './FieldRenderer';
import { convertToUSD } from '@m/shared/logic/currency';
import { SERVICE_DEFAULTS, buildServicePayload, buildServiceName, validateService, nightsBetween, findPossibleDuplicate } from '@m/shared/logic/services';
import { splitFor, agentRatePct } from '@m/shared/logic/commissions';
import { buildTripPayload, soldTripFromTrip, missingForSold } from '@m/shared/logic/trips';
import { useDraft } from '@m/lib/useDraft';
import { money, fmtRange, fmtDate } from '@m/lib/format';
import { parseLocalDate } from '@/components/utils/dateHelpers';
import { haptic } from '@m/lib/platform';
import { cn } from '@/lib/utils';

const STEPS = [
  { key: 'viaje', label: 'Viaje' },
  { key: 'tipo', label: 'Tipo' },
  { key: 'detalles', label: 'Detalles' },
  { key: 'precio', label: 'Precio' },
  { key: 'revision', label: 'Revisar' },
];
const PREFS_KEY = 'nomad_capture_prefs';
const readPrefs = () => {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; }
};

export default function NewReservationScreen() {
  const [params] = useSearchParams();
  const tripParam = params.get('viaje');
  const editId = params.get('servicio');
  const copyId = params.get('copiar');
  const sourceId = editId || copyId;
  const { services, tripLoading } = useTripData(sourceId ? tripParam : null);
  const source = sourceId ? services.find((s) => s.id === sourceId) : null;

  if (sourceId && (tripLoading || !services.length)) {
    return <Screen title="Reservación" back><div className="py-20 flex justify-center"><Spinner /></div></Screen>;
  }
  return <Wizard key={sourceId || 'new'} tripParam={tripParam} source={source} mode={editId ? 'edit' : copyId ? 'copy' : 'new'} />;
}

function initialFromService(s, mode) {
  // Igual que ServiceForm al editar: base + metadata. Como ya no existe el fee de YTC, se muestra el
  // precio guardado COMPLETO (si un vuelo viejo lo incluía, se conserva tal cual; no se resta nada).
  const f = {
    ...s,
    ...(s.metadata || {}),
    total_price: s.total_price || s.price || 0,
    local_currency: s.local_currency || s.metadata?.local_currency || 'USD',
    local_amount: s.local_amount || s.metadata?.local_amount || 0,
  };
  if (mode === 'copy') {
    ['id', 'created_date', 'created_by', 'updated_date', 'paid_to_agent', 'paid_to_agency', 'paid_to_agency_date', 'commission_paid', 'amount_paid_to_supplier'].forEach((k) => delete f[k]);
    f.reservation_status = 'reservado';
  }
  return f;
}

function Wizard({ tripParam, source, mode }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { agent } = useAgent();
  const { data: soldTrips = [], isLoading: soldLoading } = useMySoldTrips();
  const { data: userRecord } = useMyUserRecord();
  const { data: customOptions = [] } = useServiceDropdownOptions();
  const cat = useMemo(() => buildCatalogs(customOptions), [customOptions]);
  const prefs = useMemo(readPrefs, []);

  const initial = useMemo(() => {
    if (source) return { step: 'detalles', tripId: tripParam, form: initialFromService(source, mode), showMore: true };
    return { step: tripParam ? 'tipo' : 'viaje', tripId: tripParam || null, form: { ...SERVICE_DEFAULTS, booked_by: prefs.booked_by || SERVICE_DEFAULTS.booked_by }, showMore: false };
  }, [source, mode, tripParam, prefs.booked_by]);

  const draftKey = mode === 'edit' ? `reservation:edit:${source?.id}` : `reservation:new:${tripParam || 'any'}`;
  const [state, setState, draft] = useDraft(draftKey, initial);
  const { step, tripId, form, showMore } = state;
  const set = (patch) => setState((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));
  const setForm = (patch) => set((s) => ({ form: { ...s.form, ...patch } }));

  const trip = soldTrips.find((t) => t.id === tripId);
  const tripData = useTripData(tripId);
  const mutations = useTripMutations(tripId, tripData.services, tripData.clientPayments, tripData.supplierPayments);
  const [errors, setErrors] = useState({});
  const [dupAck, setDupAck] = useState(false);
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const ratePct = agentRatePct(userRecord);

  const type = form.service_type;
  const schema = useMemo(() => fieldsFor(type, cat), [type, cat]);
  const provider = providerFieldFor(type, form, cat);
  const payload = useMemo(() => (tripId ? buildServicePayload(form, tripId) : null), [form, tripId]);
  const duplicate = useMemo(() => {
    if (!payload || mode === 'edit') return null;
    return findPossibleDuplicate(payload, tripData.services || []);
  }, [payload, tripData.services, mode]);

  // Autollenado: fechas y pasajeros desde el viaje al elegir el tipo
  const applyType = (t) => {
    haptic();
    const fields = fieldsFor(t, cat);
    const patch = { service_type: t };
    [...fields.main, ...fields.more].forEach((f) => {
      if (form[f.key]) return;
      if (f.dateFrom === 'start' && trip?.start_date) patch[f.key] = trip.start_date;
      if (f.dateFrom === 'end' && trip?.end_date) patch[f.key] = trip.end_date;
      if (f.defaultFrom === 'travelers') {
        const n = parseInt(trip?.travelers) || (trip?.num_adults || 0) + (trip?.num_children || 0);
        if (n) patch[f.key] = String(n);
      }
      if (f.default && !form[f.key]) patch[f.key] = f.default;
    });
    const n = nightsBetween(patch.check_in || form.check_in, patch.check_out || form.check_out);
    if (t === 'hotel' && n) patch.nights = n;
    const cn2 = nightsBetween(patch.cruise_departure_date || form.cruise_departure_date, patch.cruise_arrival_date || form.cruise_arrival_date);
    if (t === 'crucero' && cn2) patch.cruise_nights = cn2;
    // Consolidador: igual que el CRM, se asigna al cambiar la agencia (setBookedBy, ServiceForm.jsx:1824).
    // Ya no hay fee de YTC, así que no afecta el precio.
    const p = readPrefs()[`payment_type:${t}`];
    if (p && !form.payment_type) patch.payment_type = p;
    set((s) => ({ form: { ...s.form, ...patch }, step: 'detalles' }));
  };

  const setField = (key, value, resets) => {
    const patch = { [key]: value };
    (resets || []).forEach((r) => (patch[r] = ''));
    if (['check_in', 'check_out'].includes(key)) {
      const n = nightsBetween(key === 'check_in' ? value : form.check_in, key === 'check_out' ? value : form.check_out);
      if (n > 0) patch.nights = n;
    }
    if (['cruise_departure_date', 'cruise_arrival_date'].includes(key)) {
      const n = nightsBetween(key === 'cruise_departure_date' ? value : form.cruise_departure_date, key === 'cruise_arrival_date' ? value : form.cruise_arrival_date);
      if (n > 0) patch.cruise_nights = n;
    }
    setForm(patch);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const setBookedBy = (v) => {
    // ServiceForm.jsx:1824 — para vuelos, Montecito fuerza YTC y Nomad lo limpia
    const patch = { booked_by: v };
    if (type === 'vuelo') patch.flight_consolidator = v === 'montecito' ? 'ytc' : '';
    setForm(patch);
  };

  const goto = (k) => {
    window.scrollTo({ top: 0 });
    set({ step: k });
  };

  const next = () => {
    if (step === 'detalles') {
      const e = {};
      if (form.check_in && form.check_out && form.check_out < form.check_in) e.check_out = 'El check-out es antes del check-in';
      if (form.cruise_departure_date && form.cruise_arrival_date && form.cruise_arrival_date < form.cruise_departure_date) e.cruise_arrival_date = 'La llegada es antes de la salida';
      setErrors(e);
      if (Object.keys(e).length) return;
      goto('precio');
    } else if (step === 'precio') {
      const e = validateService(form);
      setErrors(e);
      if (Object.keys(e).length) {
        toast.error(Object.values(e)[0]);
        return;
      }
      goto('revision');
    }
  };

  const save = async () => {
    if (savingRef.current) return; // evita doble toque => doble registro
    const e = validateService(form);
    if (Object.keys(e).length) {
      setErrors(e);
      goto('precio');
      return;
    }
    if (duplicate && !dupAck) {
      toast.warning('Confirma que no es una reservación duplicada.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const data = buildServicePayload(form, tripId);
      if (mode === 'edit') await mutations.updateServiceMutation.mutateAsync({ id: source.id, data });
      else await mutations.createServiceMutation.mutateAsync(data);
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), booked_by: form.booked_by, [`payment_type:${type}`]: form.payment_type }));
      } catch { /* noop */ }
      draft.clear();
      qc.invalidateQueries({ queryKey: ['allServices'] });
      qc.invalidateQueries({ queryKey: ['soldTrips'] });
      haptic('medium');
      toast.success(mode === 'edit' ? 'Reservación actualizada' : 'Reservación guardada', {
        action: mode !== 'edit' ? { label: 'Agregar otra', onClick: () => navigate(`/reserva/nueva?viaje=${tripId}`) } : undefined,
      });
      navigate(`/viajes/vendidos/${tripId}`, { replace: true });
    } catch (err) {
      // El borrador NO se borra: la agente puede reintentar sin recapturar
      toast.error(`No se pudo guardar. Tu captura sigue aquí. ${friendlyError(err)}`);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const stepIdx = STEPS.findIndex((s) => s.key === step);
  const title = mode === 'edit' ? 'Editar reservación' : 'Nueva reservación';

  const footer =
    step === 'detalles' || step === 'precio' || step === 'revision' ? (
      <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t hairline px-4 pt-3 flex gap-2" style={{ paddingBottom: 'max(var(--sab), 12px)' }}>
        {mode !== 'edit' || step !== 'detalles' ? (
          <Button variant="outline" size="lg" className="w-28" onClick={() => goto(STEPS[Math.max(0, stepIdx - 1)].key)}>Atrás</Button>
        ) : null}
        {step === 'revision' ? (
          <Button size="lg" className="flex-1" loading={saving} onClick={save}><Check className="w-5 h-5" /> {mode === 'edit' ? 'Guardar cambios' : 'Confirmar y guardar'}</Button>
        ) : (
          <Button size="lg" className="flex-1" onClick={next}>Continuar</Button>
        )}
      </div>
    ) : null;

  return (
    <Screen title={title} back footer={footer}>
      {/* Progreso */}
      <div className="flex gap-1.5 mb-1">
        {STEPS.map((s, i) => <div key={s.key} className={cn('h-1 flex-1 rounded-full', i <= stepIdx ? 'bg-nomad' : 'bg-line')} />)}
      </div>
      <div className="flex justify-between text-[11px] font-semibold text-ink-3 mb-4">
        <span>Paso {stepIdx + 1} de {STEPS.length} · {STEPS[stepIdx]?.label}</span>
        {draft.restored && mode === 'new' ? <button onClick={draft.discard} className="text-nomad">Descartar borrador</button> : null}
      </div>

      {trip && step !== 'viaje' ? (
        <button onClick={() => mode === 'new' && goto('viaje')} className="w-full mb-4 flex items-center gap-3 p-3 rounded-2xl bg-nomad-50 text-left">
          <PlaneTakeoff className="w-5 h-5 text-nomad shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold truncate">{trip.client_name}</div>
            <div className="text-[12px] text-ink-2 truncate">{trip.metadata?.trip_name ? `${trip.metadata.trip_name} · ` : ''}{trip.destination} · {fmtRange(trip.start_date, trip.end_date)}</div>
          </div>
          {mode === 'new' ? <span className="text-[12px] font-semibold text-nomad">Cambiar</span> : null}
        </button>
      ) : null}

      {step === 'viaje' && <TripStep soldTrips={soldTrips} loading={soldLoading} selected={tripId} onPick={(id) => { haptic(); set({ tripId: id, step: 'tipo' }); }} agent={agent} />}

      {step === 'tipo' && (
        <div className="grid grid-cols-2 gap-3">
          {SERVICE_TYPES.map((t) => {
            const M = TYPE_META[t.value];
            return (
              <button key={t.value} onClick={() => applyType(t.value)} className={cn('pressable h-[104px] rounded-2xl border bg-white flex flex-col items-start justify-between p-4 text-left', form.service_type === t.value && step !== 'tipo' ? 'border-nomad' : 'hairline')}>
                <M.icon className="w-7 h-7 text-nomad" strokeWidth={1.8} />
                <div>
                  <div className="text-[16px] font-semibold">{t.label}</div>
                  <div className="text-[12px] text-ink-3">{M.hint}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {step === 'detalles' && (
        <div>
          <div className="flex items-center gap-2 mb-4">
            {React.createElement(TYPE_META[type]?.icon || Info, { className: 'w-5 h-5 text-nomad' })}
            <h2 className="text-[18px] font-bold">{SERVICE_TYPES.find((t) => t.value === type)?.label}</h2>
            {mode === 'new' ? <button onClick={() => goto('tipo')} className="ml-auto text-[13px] font-semibold text-nomad">Cambiar tipo</button> : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {schema.main.map((f) => <FieldRenderer key={f.key} field={f} form={form} setField={setField} error={errors[f.key]} />)}
          </div>
          {schema.more.length ? (
            <>
              <button onClick={() => set({ showMore: !showMore })} className="mt-5 w-full flex items-center justify-between h-11 px-1 text-[14px] font-semibold text-nomad">
                Más detalles (opcional) <ChevronDown className={cn('w-4 h-4 transition-transform', showMore && 'rotate-180')} />
              </button>
              {showMore ? (
                <div className="grid grid-cols-2 gap-3 mt-1">
                  {schema.more.map((f) => <FieldRenderer key={f.key} field={f} form={form} setField={setField} error={errors[f.key]} />)}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      )}

      {step === 'precio' && (
        <PriceStep form={form} setForm={setForm} setField={setField} setBookedBy={setBookedBy} errors={errors} provider={provider} ratePct={ratePct} />
      )}

      {step === 'revision' && payload && (
        <Review payload={payload} form={form} ratePct={ratePct} duplicate={duplicate} dupAck={dupAck} setDupAck={setDupAck} goto={goto} provider={provider} />
      )}
    </Screen>
  );
}

/* ----------------------------- Paso 1: viaje ----------------------------- */

function TripStep({ soldTrips, loading, selected, onPick, agent }) {
  const [q, setQ] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const list = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nq = q.toLowerCase();
    return soldTrips
      .filter((t) => !nq || `${t.client_name} ${t.destination} ${t.metadata?.trip_name || ''}`.toLowerCase().includes(nq))
      .map((t) => ({ ...t, _end: parseLocalDate(t.end_date || t.start_date) }))
      .sort((a, b) => {
        const af = a._end && a._end >= today ? 0 : 1;
        const bf = b._end && b._end >= today ? 0 : 1;
        if (af !== bf) return af - bf;
        return af === 0 ? String(a.start_date).localeCompare(String(b.start_date)) : String(b.start_date).localeCompare(String(a.start_date));
      });
  }, [soldTrips, q]);

  return (
    <div>
      <h2 className="text-[18px] font-bold mb-1">¿A qué viaje pertenece?</h2>
      <p className="text-sm text-ink-2 mb-3">Las reservaciones se capturan en viajes <strong>vendidos</strong>. Si todavía es una cotización, márcala como vendida desde Viajes → Cotizando, o crea aquí el viaje vendido.</p>
      <Button variant="secondary" block onClick={() => setCreateOpen(true)}><Plus className="w-4 h-4" /> Nuevo viaje vendido</Button>
      <div className="mt-3"><SearchBar value={q} onChange={setQ} placeholder="Cliente o destino" /></div>
      <div className="mt-3">
        {loading ? <div className="py-10 flex justify-center"><Spinner /></div> : (
          <List>
            {list.map((t) => (
              <Row key={t.id} onClick={() => onPick(t.id)} active={t.id === selected} icon={PlaneTakeoff} title={t.client_name} subtitle={`${t.metadata?.trip_name ? `${t.metadata.trip_name} · ` : ''}${t.destination} · ${fmtRange(t.start_date, t.end_date)}`} />
            ))}
            {list.length === 0 ? <p className="p-6 text-center text-sm text-ink-3">Sin viajes vendidos</p> : null}
          </List>
        )}
      </div>
      <QuickSoldTripSheet open={createOpen} onClose={() => setCreateOpen(false)} onCreated={onPick} agent={agent} />
    </div>
  );
}

// Crea Trip (etapa "vendido") + SoldTrip exactamente como Trips.jsx al crear un viaje vendido.
function QuickSoldTripSheet({ open, onClose, onCreated, agent }) {
  const qc = useQueryClient();
  const { data: clients = [] } = useMyClients();
  const [f, setF] = useState({ client_id: '', destination: '', start_date: '', end_date: '', travelers: '2', trip_name: '' });
  const [busy, setBusy] = useState(false);
  const client = clients.find((c) => c.id === f.client_id);
  const tripPayload = buildTripPayload({ ...f, stage: 'vendido' }, client);
  const missing = missingForSold(tripPayload);

  const create = async () => {
    if (busy || missing.length) return;
    setBusy(true);
    try {
      const trip = await supabaseAPI.entities.Trip.create({ ...tripPayload, created_by: agent.email });
      const sold = await supabaseAPI.entities.SoldTrip.create({ ...soldTripFromTrip(trip.id, tripPayload), created_by: agent.email });
      await qc.invalidateQueries({ queryKey: ['soldTrips'] });
      qc.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Viaje vendido creado');
      onClose();
      onCreated(sold.id);
    } catch (e) {
      toast.error(`No se pudo crear el viaje. ${friendlyError(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Nuevo viaje vendido" footer={<Button block size="lg" className="my-2" disabled={missing.length > 0} loading={busy} onClick={create}>Crear y continuar</Button>}>
      <div className="space-y-4 pb-2">
        <Field label="Cliente" required><ClientPicker clients={clients} value={f.client_id} onChange={(id) => setF((x) => ({ ...x, client_id: id }))} /></Field>
        <Field label="Destino" required><CountryPicker value={f.destination} onChange={(v) => setF((x) => ({ ...x, destination: v }))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Salida" required><DateInput value={f.start_date} onChange={(v) => setF((x) => ({ ...x, start_date: v }))} /></Field>
          <Field label="Regreso" required><DateInput value={f.end_date} min={f.start_date || undefined} onChange={(v) => setF((x) => ({ ...x, end_date: v }))} /></Field>
        </div>
        <Field label="Viajeros"><NumberInput decimals={false} value={f.travelers} onChange={(v) => setF((x) => ({ ...x, travelers: v }))} /></Field>
        {missing.length ? <p className="text-[12px] text-ink-3">Falta: {missing.join(', ')}</p> : null}
      </div>
    </Sheet>
  );
}

/* ----------------------------- Paso 4: precio ----------------------------- */

function PriceStep({ form, setForm, setField, setBookedBy, errors, provider, ratePct }) {
  const total = parseFloat(form.total_price) || 0;
  const share = splitFor({ ...form, commission: parseFloat(form.commission) || 0 }, ratePct / 100);
  const pct = total > 0 ? ((parseFloat(form.commission) || 0) / total) * 100 : 0;
  const currency = form.local_currency || 'USD';
  const [converting, setConverting] = useState(false);
  const [convertedFrom, setConvertedFrom] = useState(null); // solo para mostrar el tipo de cambio (no se guarda)

  // Mismo cálculo que el botón "Convertir" del CRM (ver shared/logic/currency.js)
  const convert = async () => {
    setConverting(true);
    try {
      const r = await convertToUSD(form.local_amount, currency);
      // Mismos campos que guarda el CRM: total_price, quote_exchange_rate, quote_date
      setForm({ total_price: r.usdAmount, quote_exchange_rate: r.exchangeRate, quote_date: r.quoteDate });
      setConvertedFrom(currency);
      toast.success(`${Number(form.local_amount).toLocaleString('en-US')} ${currency} = ${money(r.usdAmount, { decimals: 2 })} USD`);
    } catch (e) {
      toast.error(`No se pudo obtener el tipo de cambio automático. Puedes escribir el Precio Total (USD) manualmente. (${e.message})`);
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <Field label="Moneda">
            <SelectInput value={currency} onChange={(v) => setForm({ local_currency: v || 'USD', ...(v === 'USD' && form.local_amount > 0 ? { total_price: form.local_amount } : {}) })} options={CURRENCIES.map((c) => ({ value: c.value, label: c.value }))} placeholder="USD" />
          </Field>
          <Field label={`Monto en ${currency}`}>
            <NumberInput prefix="$" value={form.local_amount || ''} onChange={(v) => setForm({ local_amount: parseFloat(v) || 0, ...(currency === 'USD' ? { total_price: parseFloat(v) || 0 } : {}) })} />
          </Field>
        </div>
        {currency !== 'USD' ? (
          <div className="rounded-xl bg-nomad-50 p-3">
            <Button size="md" block loading={converting} disabled={!(form.local_amount > 0)} onClick={convert}>
              <RefreshCw className="w-4 h-4" /> Convertir {form.local_amount > 0 ? `${Number(form.local_amount).toLocaleString('en-US')} ${currency}` : ''} a USD
            </Button>
            <p className="text-[12px] text-ink-2 mt-2 flex gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {form.quote_exchange_rate && convertedFrom === currency
                ? `Tipo de cambio: 1 ${currency} = ${Number(form.quote_exchange_rate).toFixed(4)} USD + 1% · ${form.quote_date}`
                : 'Igual que el CRM: tipo de cambio del día + 1%. También puedes escribir el total en USD a mano.'}
            </p>
          </div>
        ) : null}
        <Field label="Precio total (USD)" required error={errors.total_price}>
          <NumberInput prefix="$" value={form.total_price || ''} onChange={(v) => setField('total_price', parseFloat(v) || 0)} error={errors.total_price} className="text-[18px] font-semibold" />
        </Field>
      </Card>

      <Card className="p-4 space-y-3">
        <Field label="Tipo de comisión" required error={errors.payment_type}>
          <Segmented value={form.payment_type || ''} onChange={(v) => setField('payment_type', v)} options={[{ value: 'bruto', label: 'BRUTO' }, { value: 'neto', label: 'NETO' }]} />
        </Field>
        <Field label="Comisión (USD)" hint={total > 0 ? `${pct.toFixed(1)}% del total · tu parte (${ratePct}%): ${money(share.agent, { decimals: 2 })}${share.montecito ? ` · Montecito: ${money(share.montecito, { decimals: 2 })}` : ''}` : undefined}>
          <NumberInput prefix="$" value={form.commission || ''} onChange={(v) => setField('commission', parseFloat(v) || 0)} />
        </Field>
        {total > 0 ? (
          <div className="flex gap-2">
            {[8, 10, 12, 15, 20].map((p) => (
              <button key={p} type="button" onClick={() => setField('commission', Math.round(total * p) / 100)} className="h-8 px-3 rounded-full bg-nomad-50 text-nomad text-[12px] font-semibold">{p}%</button>
            ))}
          </div>
        ) : null}
        <Field label="Fecha de pago de comisión"><DateInput value={form.commission_payment_date} onChange={(v) => setField('commission_payment_date', v)} /></Field>
      </Card>

      <Card className="p-4 space-y-3">
        <Field label="Agencia (IATA)">
          <Segmented value={form.booked_by || 'montecito'} onChange={setBookedBy} options={BOOKED_BY.map((b) => ({ value: b.value, label: b.label }))} />
        </Field>
        {provider ? (
          <Field label={provider.label} hint={provider.locked ? 'Con Montecito el consolidador es YTC' : undefined}>
            <SelectInput value={form[provider.key] || ''} onChange={(v) => setField(provider.key, v)} options={provider.options} disabled={provider.locked} />
          </Field>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Estatus"><SelectInput value={form.reservation_status || 'reservado'} onChange={(v) => setField('reservation_status', v || 'reservado')} options={RESERVATION_STATUSES} /></Field>
          <Field label="Límite de pago"><DateInput value={form.payment_due_date} onChange={(v) => setField('payment_due_date', v)} /></Field>
        </div>
        <Field label="Notas internas"><TextArea value={form.notes || ''} onChange={(e) => setField('notes', e.target.value)} /></Field>
      </Card>
    </div>
  );
}

/* ----------------------------- Paso 5: revisión ----------------------------- */

function Review({ payload, form, ratePct, duplicate, dupAck, setDupAck, goto, provider }) {
  const share = splitFor(payload, ratePct / 100);
  const label = (list, v) => list?.find((o) => o.value === v)?.label || v;
  return (
    <div className="space-y-4">
      {duplicate ? (
        <Card className="p-4 border-amber-200 bg-amber-50">
          <div className="flex gap-2 text-[13px] text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="font-semibold">Posible duplicado</p>
              <p>Este viaje ya tiene «{duplicate.service_name}» con la misma fecha.</p>
              <label className="flex items-center gap-2 mt-2"><input type="checkbox" checked={dupAck} onChange={(e) => setDupAck(e.target.checked)} /> No es duplicado, guardar de todos modos</label>
            </div>
          </div>
        </Card>
      ) : null}

      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <Pill tone="nomad">{SERVICE_TYPES.find((t) => t.value === payload.service_type)?.label}</Pill>
            <div className="text-[18px] font-bold mt-1.5">{buildServiceName(form)}</div>
            <div className="text-[13px] text-ink-2">{payload.start_date ? fmtDate(payload.start_date) : 'Sin fecha'}{payload.end_date ? ` → ${fmtDate(payload.end_date)}` : ''}</div>
          </div>
          <button onClick={() => goto('detalles')} className="h-9 w-9 rounded-full bg-nomad-50 text-nomad flex items-center justify-center" aria-label="Editar detalles"><Pencil className="w-4 h-4" /></button>
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-[13px] font-semibold uppercase tracking-wider text-ink-3">Importes</h3>
          <button onClick={() => goto('precio')} className="text-[13px] font-semibold text-nomad">Editar</button>
        </div>
        <div className="divide-y divide-line">
          <KeyValue label="Precio total" value={money(payload.price, { decimals: 2 })} />
          <KeyValue label="Comisión" value={`${money(payload.commission, { decimals: 2 })} · ${payload.payment_type?.toUpperCase()}`} />
          <KeyValue label={`Tu parte (${ratePct}%)`} value={money(share.agent, { decimals: 2 })} />
          <KeyValue label="Agencia" value={label(BOOKED_BY, form.booked_by)} />
          {provider ? <KeyValue label={provider.label} value={label(provider.options, form[provider.key])} /> : null}
          <KeyValue label="Estatus" value={label(RESERVATION_STATUSES, form.reservation_status)} />
          <KeyValue label="Límite de pago" value={form.payment_due_date ? fmtDate(form.payment_due_date) : null} />
          <KeyValue label="Pago de comisión" value={form.commission_payment_date ? fmtDate(form.commission_payment_date) : null} />
        </div>
      </Card>
      <p className="text-[12px] text-ink-3 px-1">Al guardar se recalculan los totales del viaje con las mismas reglas del CRM.</p>
    </div>
  );
}
