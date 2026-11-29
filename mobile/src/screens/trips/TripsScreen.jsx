import React, { useMemo, useState } from 'react';
import { useMatch, useSearchParams } from 'react-router-dom';
import { Plus, Plane, PlaneTakeoff } from 'lucide-react';
import SplitView from '@m/components/SplitView';
import { Screen, SearchBar, Segmented, Chips, List, Row, Pill, ListSkeleton, ErrorState, Empty, IconButton, Button } from '@m/components/ui';
import { useMyTrips, useMySoldTrips } from '@m/data/queries';
import { STAGES, stageOf } from '@m/shared/logic/trips';
import { fmtRange, money } from '@m/lib/format';
import { STATUS_CONFIG } from '@/pages/SoldTripDetail/constants/serviceConstants';
import { parseLocalDate } from '@/components/utils/dateHelpers';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const STATUS_TONE = { pendiente: 'gold', parcial: 'sky', pagado: 'green', completado: 'green' };

export default function TripsScreen() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'vendidos' ? 'vendidos' : 'proceso';
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('activos');
  const [when, setWhen] = useState('proximos');
  const tripsQ = useMyTrips();
  const soldQ = useMySoldTrips();
  const mProc = useMatch('/viajes/proceso/:id');
  const mSold = useMatch('/viajes/vendidos/:id');
  const activeId = mProc?.params?.id || mSold?.params?.id;

  const trips = useMemo(() => {
    const nq = norm(q);
    return (tripsQ.data || [])
      .filter((t) => t.stage !== 'vendido')
      .filter((t) => (stage === 'activos' ? t.stage !== 'perdido' : stage === 'todos' ? true : t.stage === stage))
      .filter((t) => !nq || norm(`${t.client_name} ${t.destination} ${t.trip_name}`).includes(nq))
      .sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  }, [tripsQ.data, q, stage]);

  const sold = useMemo(() => {
    const nq = norm(q);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return (soldQ.data || [])
      .filter((t) => {
        const end = parseLocalDate(t.end_date || t.start_date);
        if (when === 'proximos') return !end || end >= today;
        if (when === 'pasados') return end && end < today;
        return true;
      })
      .filter((t) => !nq || norm(`${t.client_name} ${t.destination} ${t.metadata?.trip_name}`).includes(nq))
      .sort((a, b) => (when === 'pasados' ? String(b.start_date).localeCompare(String(a.start_date)) : String(a.start_date).localeCompare(String(b.start_date))));
  }, [soldQ.data, q, when]);

  const openCount = (tripsQ.data || []).filter((t) => !['vendido', 'perdido'].includes(t.stage)).length;
  const q0 = tab === 'proceso' ? tripsQ : soldQ;

  const list = (
    <Screen title="Viajes" actions={<IconButton icon={Plus} label="Nuevo viaje" to="/viajes/proceso/nuevo" />}>
      <Segmented
        value={tab}
        onChange={(v) => setParams(v === 'vendidos' ? { tab: 'vendidos' } : {}, { replace: true })}
        options={[{ value: 'proceso', label: 'En proceso', count: openCount }, { value: 'vendidos', label: 'Vendidos', count: (soldQ.data || []).length }]}
      />
      <div className="mt-3"><SearchBar value={q} onChange={setQ} placeholder="Cliente o destino" /></div>
      <div className="mt-3">
        {tab === 'proceso' ? (
          <Chips value={stage} onChange={setStage} options={[{ value: 'activos', label: 'Activos' }, ...STAGES.filter((s) => s.key !== 'vendido').map((s) => ({ value: s.key, label: s.label })), { value: 'todos', label: 'Todos' }]} />
        ) : (
          <Chips value={when} onChange={setWhen} options={[{ value: 'proximos', label: 'Próximos y en curso' }, { value: 'pasados', label: 'Pasados' }, { value: 'todos', label: 'Todos' }]} />
        )}
      </div>
      <div className="mt-3">
        {q0.error ? <ErrorState error={q0.error} onRetry={q0.refetch} /> : q0.isLoading ? <ListSkeleton rows={6} /> : tab === 'proceso' ? (
          trips.length === 0 ? (
            <Empty icon={Plane} title="Sin viajes en proceso" text="Registra una nueva solicitud de viaje." action={<Button to="/viajes/proceso/nuevo"><Plus className="w-4 h-4" /> Nuevo viaje</Button>} />
          ) : (
            <List>
              {trips.map((t) => {
                const st = stageOf(t.stage);
                return (
                  <Row
                    key={t.id}
                    to={`/viajes/proceso/${t.id}`}
                    active={t.id === activeId}
                    icon={Plane}
                    iconTone="sky"
                    title={t.client_name || 'Sin cliente'}
                    subtitle={`${t.trip_name ? `${t.trip_name} · ` : ''}${t.destination || '—'}${t.start_date ? ` · ${fmtRange(t.start_date, t.end_date)}` : ''}`}
                    right={<span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-2"><span className="w-2 h-2 rounded-full" style={{ background: st.color }} />{st.label}</span>}
                  />
                );
              })}
            </List>
          )
        ) : sold.length === 0 ? (
          <Empty icon={PlaneTakeoff} title="Sin viajes vendidos aquí" text="Cambia el filtro para ver otros viajes." />
        ) : (
          <List>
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
