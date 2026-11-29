// Detalle de viaje en proceso: datos, cliente, etapa y seguimiento.
import { can, Writable } from '@m/lib/mode';
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, CheckCircle2, ArrowRight } from 'lucide-react';
import { Screen, Section, Card, List, Row, Avatar, KeyValue, Empty, Skeleton, IconButton, Button, Sheet, Field, TextInput, friendlyError } from '@m/components/ui';
import { useMyTrips, useMyClients, useMySoldTrips, useAgent, supabaseAPI } from '@m/data/queries';
import { STAGES, STAGE_ORDER, stageOf, missingForSold, soldTripFromTrip, clientFullName } from '@m/shared/logic/trips';
import { fmtRange, money, ago } from '@m/lib/format';
import { cn } from '@/lib/utils';

export default function TripDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { agent } = useAgent();
  const { data: trips = [], isLoading } = useMyTrips();
  const { data: clients = [] } = useMyClients();
  const { data: soldTrips = [] } = useMySoldTrips();
  const [busy, setBusy] = useState(null);
  const [lostOpen, setLostOpen] = useState(false);
  const [lostReason, setLostReason] = useState('');
  const trip = trips.find((t) => t.id === id);

  if (isLoading) return <Screen title="Viaje" back="/viajes"><Skeleton className="h-48 mt-2" /></Screen>;
  if (!trip) return <Screen title="Viaje" back="/viajes"><Empty title="Viaje no encontrado" text="Puede que se haya eliminado o que no te corresponda." /></Screen>;

  const client = clients.find((c) => c.id === trip.client_id);
  const st = stageOf(trip.stage);
  const linkedSold = soldTrips.find((s) => s.trip_id === trip.id);

  const moveTo = async (stage, extra = {}) => {
    if (busy) return;
    if (stage === 'vendido') {
      const missing = missingForSold(trip);
      if (missing.length) {
        toast.error(`Para marcar como vendido, primero completa: ${missing.join(', ')}.`);
        return;
      }
    }
    setBusy(stage);
    try {
      let soldId = linkedSold?.id;
      if (stage === 'vendido' && !soldId) {
        soldId = (await supabaseAPI.entities.SoldTrip.create({ ...soldTripFromTrip(trip.id, trip), created_by: agent.email })).id;
      }
      await supabaseAPI.entities.Trip.update(trip.id, { stage, ...extra });
      qc.invalidateQueries({ queryKey: ['trips'] });
      qc.invalidateQueries({ queryKey: ['soldTrips'] });
      if (stage === 'vendido') {
        toast.success('¡Viaje vendido! Ahora captura sus reservaciones.');
        navigate(`/viajes/vendidos/${soldId}`);
      } else toast.success(`Etapa: ${stageOf(stage).label}`);
    } catch (err) {
      toast.error(`No se pudo actualizar. ${friendlyError(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const idx = STAGE_ORDER.indexOf(trip.stage);
  const next = idx >= 0 && idx < STAGE_ORDER.length - 1 ? STAGE_ORDER[idx + 1] : null;

  return (
    <Screen title={trip.trip_name || trip.destination || 'Cotización'} back="/viajes" actions={<Writable cap="trips"><IconButton icon={Pencil} label="Editar" to={`/viajes/proceso/${trip.id}/editar`} /></Writable>}>
      <Card className="p-4">
        <div className="flex items-center gap-2 text-[12px] font-semibold" style={{ color: st.color }}>
          <span className="w-2 h-2 rounded-full" style={{ background: st.color }} /> {st.label}
        </div>
        <h2 className="text-[22px] font-bold tracking-tight mt-1">{trip.trip_name || trip.destination}</h2>
        <p className="text-sm text-ink-2">{trip.client_name}</p>
        <p className="text-[12px] text-ink-3 mt-1">Cotización · creada {ago(trip.created_date)}</p>
      </Card>

      {/* Ya vendida: vive en "Vendidos" */}
      {trip.stage === 'vendido' || linkedSold ? (
        <Card className="p-4 mt-4 bg-nomad-50 border-nomad-200">
          <div className="flex items-center gap-2 font-semibold text-nomad"><CheckCircle2 className="w-5 h-5" /> Esta cotización ya se vendió</div>
          <p className="text-[13px] text-ink-2 mt-1">Las reservaciones, pagos y comisiones se manejan en su viaje vendido.</p>
          {linkedSold ? <Button block className="mt-3" to={`/viajes/vendidos/${linkedSold.id}`}>Ir al viaje vendido <ArrowRight className="w-4 h-4" /></Button> : null}
        </Card>
      ) : (
        <Section title="Etapa de la cotización">
          {/* Pipeline: nuevo → cotizando → propuesta → aceptado */}
          <div className="flex gap-1.5">
            {STAGE_ORDER.filter((k) => k !== 'vendido').map((k, i) => (
              <div key={k} className={cn('h-1.5 flex-1 rounded-full', idx >= i ? 'bg-nomad' : 'bg-line')} />
            ))}
          </div>
          <div className="flex justify-between text-[11px] text-ink-3 mt-1.5 px-0.5">
            {STAGE_ORDER.filter((k) => k !== 'vendido').map((k) => <span key={k} className={cn(k === trip.stage && 'text-nomad font-semibold')}>{stageOf(k).label}</span>)}
          </div>

          {can('trips') && (<>
          <div className="grid grid-cols-2 gap-2 mt-4">
            {STAGES.filter((s) => !['vendido', 'perdido', trip.stage].includes(s.key)).map((s) => (
              <Button key={s.key} variant={s.key === next ? 'secondary' : 'outline'} loading={busy === s.key} onClick={() => moveTo(s.key)}>
                {s.key === next ? <ArrowRight className="w-4 h-4" /> : null}
                {s.label}
              </Button>
            ))}
            {trip.stage !== 'perdido' ? <Button variant="danger" onClick={() => setLostOpen(true)}>Perdida</Button> : null}
          </div>

          <Button block size="lg" className="mt-3" loading={busy === 'vendido'} onClick={() => moveTo('vendido')}>
            <CheckCircle2 className="w-5 h-5" /> ¡Se vendió! Pasar a Vendidos
          </Button>
          <p className="text-[12px] text-ink-3 mt-2 px-1">Se crea el viaje vendido (igual que en el CRM) para capturar sus reservaciones.</p>
          </>)}
        </Section>
      )}

      <Section title="Detalles">
        <Card className="px-4 py-1 divide-y divide-line">
          <KeyValue label="Destino" value={trip.destination} />
          <KeyValue label="Fechas" value={trip.start_date ? fmtRange(trip.start_date, trip.end_date) : null} />
          <KeyValue label="Viajeros" value={trip.travelers} />
          <KeyValue label="Presupuesto" value={trip.budget ? money(trip.budget) : null} />
          <KeyValue label="Motivo de pérdida" value={trip.stage === 'perdido' ? trip.lost_reason : null} />
        </Card>
        {trip.notes ? <Card className="p-4 mt-3 text-[14px] whitespace-pre-wrap">{trip.notes}</Card> : null}
      </Section>

      {client ? (
        <Section title="Cliente">
          <List>
            <Row to={`/clientes/${client.id}`} leading={<Avatar name={clientFullName(client)} />} title={clientFullName(client)} subtitle={[client.email, client.phone].filter(Boolean).join(' · ')} />
          </List>
        </Section>
      ) : null}

      <Sheet open={lostOpen} onClose={() => setLostOpen(false)} title="Marcar como perdida">
        <Field label="Motivo" required><TextInput value={lostReason} onChange={(e) => setLostReason(e.target.value)} autoFocus placeholder="Ej. Cambió de fechas" /></Field>
        <Button block className="mt-4 mb-2" variant="danger" disabled={!lostReason.trim()} loading={busy === 'perdido'} onClick={async () => { await moveTo('perdido', { lost_reason: lostReason.trim() }); setLostOpen(false); }}>
          Confirmar
        </Button>
      </Sheet>
    </Screen>
  );
}

