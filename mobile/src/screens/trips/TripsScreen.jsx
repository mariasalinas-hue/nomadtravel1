// Viajes = dos etapas del mismo ciclo, igual que en el CRM:
//   • Cotizando  → sales pipeline (tabla trips; "Cotizaciones" en el CRM). Agrupado por etapa.
//   • Vendidos   → viajes vendidos (tabla sold_trips; "Corsario" en el CRM). Aquí se capturan reservaciones.
// Al marcar una cotización como "Vendido" se crea su viaje vendido y sale del pipeline.
import { can } from '@m/lib/mode';
import React, { useMemo, useState } from 'react';
import { useMatch, useSearchParams } from 'react-router-dom';
import { Plus, Plane, PlaneTakeoff, ArrowRight } from 'lucide-react';
import SplitView from '@m/components/SplitView';
import { Screen, SearchBar, Segmented, Chips, List, Row, Pill, ListSkeleton, ErrorState, Empty, IconButton, Button } from '@m/components/ui';
import { useMyTrips, useMySoldTrips } from '@m/data/queries';
import { STAGE_ORDER, stageOf } from '@m/shared/logic/trips';
import { fmtRange, money } from '@m/lib/format';
import { STATUS_CONFIG } from '@/pages/SoldTripDetail/constants/serviceConstants';
import { parseLocalDate } from '@/components/utils/dateHelpers';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const STATUS_TONE = { pendiente: 'gold', parcial: 'sky', pagado: 'green', completado: 'green' };
const PIPELINE = STAGE_ORDER.filter((k) => k !== 'vendido'); // nuevo → cotizando → propuesta → aceptado
const EMPTY = [];

export default function TripsScreen() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'vendidos' ? 'vendidos' : 'cotizando';
  const [q, setQ] = useState('');
  const [showLost, setShowLost] = useState(false);
  const [when, setWhen] = useState('proximos');
  const tripsQ = useMyTrips();
  const soldQ = useMySoldTrips();
  const mProc = useMatch('/viajes/proceso/:id');
  const mSold = useMatch('/viajes/vendidos/:id');
  const activeId = mProc?.params?.id || mSold?.params?.id;
  const allTrips = tripsQ.data ?? EMPTY;

  // Pipeline: cotizaciones abiertas agrupadas por etapa (las vendidas ya viven en "Vendidos")
  const pipeline = useMemo(() => {
    const nq = norm(q);
    const match = (t) => !nq || norm(`${t.client_name} ${t.destination} ${t.trip_name}`).includes(nq);
    const byStage = Object.fromEntries([...PIPELINE, 'perdido'].map((k) => [k, []]));
    allTrips.filter(match).forEach((t) => byStage[t.stage]?.push(t));
    Object.values(byStage).forEach((l) => l.sort((a, b) => String(b.created_date).localeCompare(String(a.created_date))));
    return byStage;
  }, [allTrips, q]);

  const sold = useMemo(() => {
    const nq = norm(q);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return (soldQ.data ?? EMPTY)
      .filter((t) => {
        const end = parseLocalDate(t.end_date || t.start_date);
        if (when === 'proximos') return !end || end >= today;
        if (when === 'pasados') return end && end < today;
        return true;
      })
      .filter((t) => !nq || norm(`${t.client_name} ${t.destination} ${t.metadata?.trip_name}`).includes(nq))
      .sort((a, b) => (when === 'pasados' ? String(b.start_date).localeCompare(String(a.start_date)) : String(a.start_date).localeCompare(String(b.start_date))));
  }, [soldQ.data, q, when]);

  const openCount = allTrips.filter((t) => PIPELINE.includes(t.stage)).length;
  const lostCount = allTrips.filter((t) => t.stage === 'perdido').length;
  const openBudget = allTrips.filter((t) => PIPELINE.includes(t.stage)).reduce((s, t) => s + (Number(t.budget) || 0), 0);
  const q0 = tab === 'cotizando' ? tripsQ : soldQ;
  const visibleStages = showLost ? ['perdido'] : PIPELINE;
  const pipelineEmpty = visibleStages.every((k) => pipeline[k].length === 0);

  const list = (
    <Screen
      title="Viajes"
      actions={tab === 'cotizando' && can('trips') ? <IconButton icon={Plus} label="Nueva cotización" to="/viajes/proceso/nuevo" /> : null}
    >
      <Segmented
        value={tab}
        onChange={(v) => setParams(v === 'vendidos' ? { tab: 'vendidos' } : {}, { replace: true })}
        options={[{ value: 'cotizando', label: 'Cotizando', count: openCount }, { value: 'vendidos', label: 'Vendidos', count: (soldQ.data ?? EMPTY).length }]}
      />
      <p className="text-[12px] text-ink-3 mt-2 px-1">
        {tab === 'cotizando'
          ? `Tu pipeline de ventas${openBudget ? ` · ${money(openBudget)} en presupuestos` : ''}. Al venderse, el viaje pasa a Vendidos.`
          : 'Viajes ya vendidos. Aquí se capturan reservaciones, pagos y comisiones.'}
      </p>
      <div className="mt-3"><SearchBar value={q} onChange={setQ} placeholder="Cliente o destino" /></div>
      <div className="mt-3">
        {tab === 'cotizando' ? (
          <Chips value={showLost ? 'perdidas' : 'activas'} onChange={(v) => setShowLost(v === 'perdidas')} options={[{ value: 'activas', label: `Activas ${openCount}` }, { value: 'perdidas', label: `Perdidas ${lostCount}` }]} />
        ) : (
          <Chips value={when} onChange={setWhen} options={[{ value: 'proximos', label: 'Próximos y en curso' }, { value: 'pasados', label: 'Pasados' }, { value: 'todos', label: 'Todos' }]} />
        )}
      </div>

      <div className="mt-2">
        {q0.error ? <ErrorState error={q0.error} onRetry={q0.refetch} /> : q0.isLoading ? <ListSkeleton rows={6} /> : tab === 'cotizando' ? (
          pipelineEmpty ? (
            <Empty icon={Plane} title={showLost ? 'Sin cotizaciones perdidas' : 'Sin cotizaciones abiertas'} text={showLost ? undefined : 'Registra una nueva solicitud de viaje.'} action={showLost || !can('trips') ? null : <Button to="/viajes/proceso/nuevo"><Plus className="w-4 h-4" /> Nueva cotización</Button>} />
          ) : (
            visibleStages.map((k) => {
              const items = pipeline[k];
              if (!items.length) return null;
              const st = stageOf(k);
              return (
                <section key={k} className="mt-4">
                  <div className="flex items-center gap-2 mb-2 px-1">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: st.color }} />
                    <h2 className="text-[13px] font-semibold uppercase tracking-wider text-ink-2">{st.label}</h2>
                    <span className="text-[12px] text-ink-3">{items.length}</span>
                    {k === 'aceptado' ? <span className="ml-auto text-[11px] font-semibold text-nomad flex items-center gap-1">Listas para vender <ArrowRight className="w-3 h-3" /></span> : null}
                  </div>
                  <List>
                    {items.map((t) => (
                      <Row
                        key={t.id}
                        to={`/viajes/proceso/${t.id}`}
                        active={t.id === activeId}
                        icon={Plane}
                        iconTone="sky"
                        title={t.client_name || 'Sin cliente'}
                        subtitle={`${t.trip_name ? `${t.trip_name} · ` : ''}${t.destination || '—'}${t.start_date ? ` · ${fmtRange(t.start_date, t.end_date)}` : ''}`}
                        right={t.budget ? <span className="text-[13px] font-semibold num text-ink-2">{money(t.budget)}</span> : null}
                      />
                    ))}
                  </List>
                </section>
              );
            })
          )
        ) : sold.length === 0 ? (
          <Empty icon={PlaneTakeoff} title="Sin viajes vendidos aquí" text="Cambia el filtro para ver otros viajes." />
        ) : (
          <List className="mt-2">
            {sold.map((t) => (
              <Row
                key={t.id}
                to={`/viajes/vendidos/${t.id}`}
                active={t.id === activeId}
                icon={PlaneTakeoff}
                title={t.client_name}
                subtitle={`${t.metadata?.trip_name ? `${t.metadata.trip_name} · ` : ''}${t.destination} · ${fmtRange(t.start_date, t.end_date)}`}
                right={
                  <div>
                    <div className="text-[14px] font-semibold num">{money(t.total_price)}</div>
                    <Pill tone={STATUS_TONE[t.status] || 'stone'} className="mt-1">{STATUS_CONFIG[t.status]?.label || t.status}</Pill>
                  </div>
                }
              />
            ))}
          </List>
        )}
      </div>
    </Screen>
  );

  return <SplitView list={list} emptyText="Selecciona un viaje" />;
}

