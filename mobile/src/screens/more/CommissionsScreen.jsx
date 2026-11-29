// Mis comisiones — mismas etapas, % y totales que src/pages/Commissions.jsx (vista agente).
import { can } from '@m/lib/mode';
import { useChecklistActions } from '@m/data/checklist';
import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet, CheckCircle2, Undo2 } from 'lucide-react';
import { Screen, Section, Stat, Chips, List, Row, Pill, Empty, Skeleton, ErrorState, Sheet, KeyValue, Button, Card, CheckButton, friendlyError } from '@m/components/ui';
import { useMyServices, useMySoldTrips, useMyUserRecord, supabaseAPI } from '@m/data/queries';
import { commissionSummary, agentRatePct, splitFor, BUCKETS, paidToAgencyPatch, undoPaidToAgencyPatch } from '@m/shared/logic/commissions';
import { SERVICE_ICONS, SERVICE_LABELS } from '@/pages/SoldTripDetail/constants/serviceConstants';
import { money, fmtDate, fmtRange } from '@m/lib/format';
import { parseLocalDate } from '@/components/utils/dateHelpers';

const BUCKET_TONE = { proximas: 'stone', por_cobrar: 'gold', pagadas_agencia: 'sky', confirmadas: 'violet', cobradas: 'green' };

const EMPTY = [];

export default function CommissionsScreen() {
  const qc = useQueryClient();
  const servicesQ = useMyServices();
  const soldQ = useMySoldTrips();
  const { data: userRecord } = useMyUserRecord();
  const [bucket, setBucket] = useState('por_cobrar');
  const [period, setPeriod] = useState('todo');
  const [open, setOpen] = useState(null);
  const ratePct = agentRatePct(userRecord);
  const checklist = useChecklistActions();

  const services = servicesQ.data ?? EMPTY;
  const soldTrips = soldQ.data ?? EMPTY;
  const sum = useMemo(() => commissionSummary(services, soldTrips, ratePct), [services, soldTrips, ratePct]);

  // Filtro por periodo: según la fecha de fin del viaje (cuando la comisión se vuelve cobrable)
  const inPeriod = (s) => {
    if (period === 'todo') return true;
    const t = sum.tripsMap[s.sold_trip_id];
    const d = parseLocalDate(t?.end_date || t?.start_date);
    if (!d) return false;
    const now = new Date();
    if (period === 'mes') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    if (period === 'anio') return d.getFullYear() === now.getFullYear();
    if (period === 'anterior') return d.getFullYear() === now.getFullYear() - 1;
    return true;
  };

  const list = (sum.buckets[bucket] || []).filter(inPeriod).sort((a, b) => String(sum.tripsMap[a.sold_trip_id]?.end_date).localeCompare(String(sum.tripsMap[b.sold_trip_id]?.end_date)));

  const update = useMutation({
    mutationFn: ({ id, data }) => supabaseAPI.entities.TripService.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['allServices'] }),
    onError: (e) => toast.error(`No se pudo actualizar la comisión. ${friendlyError(e)}`),
  });

  const loading = servicesQ.isLoading || soldQ.isLoading;

  return (
    <Screen title="Mis comisiones" back="/mas">
      {servicesQ.error ? <ErrorState error={servicesQ.error} onRetry={servicesQ.refetch} /> : null}
      {loading ? (
        <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[92px]" />)}</div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label={`Mi parte total (${ratePct}%)`} value={money(sum.miParteTotal)} hint={`De ${money(sum.totalComisiones)} generadas`} />
          <Stat label="Por cobrar" value={money(sum.porCobrarTotal)} tone="gold" hint={`Neto ${money(sum.porCobrarNeto)} · Bruto ${money(sum.porCobrarBruto)}`} />
          <Stat label="Cobradas" value={money(sum.cobradasTotal)} hint={`Nivel ${sum.currentTier.label} (${sum.currentTier.rate}%)`} />
          <Stat label="Próximas" value={money(sum.proximasTotal * sum.RATE)} hint="Viajes que aún no terminan" />
        </div>
      )}
      {sum.nextTier ? <p className="text-[12px] text-ink-3 mt-2 px-1">Te faltan {money(sum.nextTier.threshold - sum.cobradasTotal)} cobrados para el nivel {sum.nextTier.rate}% (informativo).</p> : null}

      <Section title="Etapa">
        <Chips value={bucket} onChange={setBucket} options={BUCKETS.map((b) => ({ value: b.key, label: `${b.label} ${sum.buckets[b.key]?.length || 0}` }))} />
        <p className="text-[12px] text-ink-3 mt-2 px-1">{BUCKETS.find((b) => b.key === bucket)?.hint}{bucket === 'por_cobrar' && can('commissionReport') ? ' · Palomea ✓ cuando el proveedor pague.' : ''}</p>
      </Section>
      <div className="mt-3">
        <Chips value={period} onChange={setPeriod} options={[{ value: 'todo', label: 'Todo' }, { value: 'mes', label: 'Este mes' }, { value: 'anio', label: 'Este año' }, { value: 'anterior', label: 'Año anterior' }]} />
      </div>

      <div className="mt-3">
        {loading ? <Skeleton className="h-40" /> : list.length === 0 ? (
          <Empty icon={Wallet} title="Sin comisiones en esta etapa" />
        ) : (
          <List>
            {list.map((s) => {
              const t = sum.tripsMap[s.sold_trip_id];
              const Icon = SERVICE_ICONS[s.service_type] || Wallet;
              // Palomita rápida: en "Por cobrar" reporta que el proveedor pagó; en "Pagadas a agencia" la deshace
              const quick = (bucket === 'por_cobrar' || bucket === 'pagadas_agencia') && can('commissionReport');
              return (
                <div key={s.id} className="flex items-center pl-3">
                  {quick ? <CheckButton checked={bucket === 'pagadas_agencia'} busy={checklist.pending === s.id} onToggle={() => checklist.toggleCommission(s)} label={bucket === 'por_cobrar' ? 'El proveedor ya pagó a la agencia' : 'Deshacer reporte'} /> : null}
                  <div className="flex-1 min-w-0">
                <Row
                  onClick={() => setOpen(s)}
                  icon={quick ? undefined : Icon}
                  title={s.service_name}
                  subtitle={`${t?.client_name || ''} · ${fmtRange(t?.start_date, t?.end_date)}`}
                  meta={<span className="flex gap-1"><Pill tone={BUCKET_TONE[bucket]}>{BUCKETS.find((b) => b.key === bucket)?.label}</Pill>{s.payment_type ? <Pill tone="stone">{s.payment_type.toUpperCase()}</Pill> : <Pill tone="red">Sin tipo</Pill>}</span>}
                  right={<div><div className="text-[15px] font-semibold num">{money(splitFor(s, sum.RATE).agent)}</div><div className="text-[11px] text-ink-3 num">de {money(s.commission)}</div></div>}
                />
                  </div>
                </div>
              );
            })}
          </List>
        )}
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title="Comisión">
        {open ? (() => {
          const t = sum.tripsMap[open.sold_trip_id];
          const sp = splitFor(open, sum.RATE);
          const b = BUCKETS.find((x) => x.key === Object.keys(sum.buckets).find((k) => sum.buckets[k].some((s) => s.id === open.id)));
          return (
            <div className="pb-2">
              <div className="font-semibold">{open.service_name}</div>
              <div className="text-[13px] text-ink-2">{SERVICE_LABELS[open.service_type]} · {t?.client_name}</div>
              <Card className="px-4 py-1 mt-3 divide-y divide-line">
                <KeyValue label="Etapa" value={b?.label} />
                <KeyValue label="Comisión total" value={money(open.commission, { decimals: 2 })} />
                <KeyValue label={`Tu parte (${ratePct}%)`} value={money(sp.agent, { decimals: 2 })} />
                {sp.montecito ? <KeyValue label="Montecito (15%)" value={money(sp.montecito, { decimals: 2 })} /> : null}
                <KeyValue label="Tipo" value={open.payment_type ? open.payment_type.toUpperCase() : 'Sin clasificar'} />
                <KeyValue label="Viaje" value={fmtRange(t?.start_date, t?.end_date)} />
                <KeyValue label="Reportado el" value={open.paid_to_agency_date ? fmtDate(open.paid_to_agency_date) : null} />
              </Card>
              {/* Igual que el CRM: la agente solo reporta "el proveedor pagó a la agencia"; confirmar y pagar lo hace admin */}
              {b?.key === 'por_cobrar' && can('commissionReport') ? (
                <Button block className="mt-4" loading={update.isPending} onClick={() => update.mutate({ id: open.id, data: paidToAgencyPatch(open) }, { onSuccess: () => { toast.success('Reportado a administración'); setOpen(null); } })}>
                  <CheckCircle2 className="w-4 h-4" /> El proveedor ya pagó a la agencia
                </Button>
              ) : null}
              {b?.key === 'pagadas_agencia' && can('commissionReport') ? (
                <Button block variant="outline" className="mt-4" loading={update.isPending} onClick={() => update.mutate({ id: open.id, data: undoPaidToAgencyPatch() }, { onSuccess: () => { toast.success('Reporte deshecho'); setOpen(null); } })}>
                  <Undo2 className="w-4 h-4" /> Deshacer reporte
                </Button>
              ) : null}
              <Button block variant="ghost" className="mt-2" to={`/viajes/vendidos/${open.sold_trip_id}`}>Ver reservación y viaje</Button>
            </div>
          );
        })() : null}
      </Sheet>
    </Screen>
  );
}
