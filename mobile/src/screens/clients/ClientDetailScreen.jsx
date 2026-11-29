import React from 'react';
import { Writable } from '@m/lib/mode';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Phone, MessageCircle, Mail, Pencil, Plane, PlaneTakeoff, FileText, Heart, Users, Plus, StickyNote } from 'lucide-react';
import { Screen, Section, List, Row, Avatar, Card, KeyValue, Pill, Empty, ErrorState, Skeleton, IconButton, Button } from '@m/components/ui';
import { useMyClients, useMySoldTrips, useMyTrips, supabaseAPI } from '@m/data/queries';
import { clientFullName, stageOf } from '@m/shared/logic/trips';
import { fmtDate, fmtRange, money } from '@m/lib/format';
import { telHref, waHref, mailHref } from '@m/lib/platform';
import { STATUS_CONFIG } from '@/pages/SoldTripDetail/constants/serviceConstants';

// Etiquetas de preferencias (mismas claves que ClientPreferencesForm.jsx del CRM)
const PREF_LABELS = {
  flight_class: 'Clase de vuelo', seat_preference: 'Asiento', frequent_flyer_programs: 'Viajero frecuente',
  ground_transport: 'Transporte terrestre', car_rental_type: 'Auto de renta', train_class: 'Clase de tren',
  accommodation_type: 'Alojamiento', hotel_loyalty_programs: 'Lealtad hotelera', room_view: 'Vista de habitación',
  bed_type: 'Tipo de cama', hotel_amenities: 'Comodidades', pet_friendly: 'Viaja con mascotas',
  dietary_restrictions: 'Restricciones / alergias', cuisine_preferences: 'Cocina preferida', meal_plan: 'Plan de comidas',
  restaurant_atmosphere: 'Ambiente en restaurantes', beverage_preferences: 'Bebidas', activity_interests: 'Intereses',
  travel_pace: 'Ritmo de viaje', guided_tours: 'Tours guiados', travel_style: 'Estilo de viaje', climate_preference: 'Clima',
  trip_purpose: 'Propósito', accessibility_needs: 'Accesibilidad', language_preferences: 'Idiomas', budget_range: 'Presupuesto',
  travel_companions: 'Acompañantes habituales', dislikes: 'No le gusta', recently_visited: 'Visitado recientemente',
  additional_notes: 'Notas adicionales',
};
const SOURCE = { referido: 'Referido', instagram: 'Instagram', facebook: 'Facebook', otro: 'Otro' };

export default function ClientDetailScreen() {
  const { id } = useParams();
  const { data: clients = [], isLoading, error, refetch } = useMyClients();
  const { data: soldTrips = [] } = useMySoldTrips();
  const { data: trips = [] } = useMyTrips();
  const client = clients.find((c) => c.id === id);

  const docsQ = useQuery({
    queryKey: ['travelDocuments', id],
    queryFn: () => supabaseAPI.entities.TravelDocument.filter({ client_id: id }),
    enabled: !!client,
  });

  if (isLoading) return <Screen title="Cliente" back="/clientes"><Skeleton className="h-40 mt-2" /></Screen>;
  if (error) return <Screen title="Cliente" back="/clientes"><ErrorState error={error} onRetry={refetch} /></Screen>;
  if (!client) return <Screen title="Cliente" back="/clientes"><Empty icon={Users} title="Cliente no encontrado" text="Puede que se haya eliminado o que no te corresponda." /></Screen>;

  const name = clientFullName(client);
  const mySold = soldTrips.filter((t) => t.client_id === id || t.metadata?.client_ids?.includes(id)).sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
  const myTrips = trips.filter((t) => (t.client_id === id || t.metadata?.client_ids?.includes(id)) && t.stage !== 'vendido');
  const prefs = Object.entries(client.preferences || {}).filter(([, v]) => v !== '' && v != null && v !== false);
  const companions = Array.isArray(client.companions) ? client.companions : [];
  const phone = client.phone || client.whatsapp;
  const lifetime = mySold.reduce((s, t) => s + (t.total_price || 0), 0);

  return (
    <Screen title={name} back="/clientes" actions={<Writable cap="clients"><IconButton icon={Pencil} label="Editar" to={`/clientes/${id}/editar`} /></Writable>}>
      <div className="flex flex-col items-center text-center pt-2">
        <Avatar name={name} size={72} />
        <h2 className="mt-3 text-[22px] font-bold tracking-tight">{name}</h2>
        <p className="text-sm text-ink-2">
          {[client.source && SOURCE[client.source], client.birth_date && `Nac. ${fmtDate(client.birth_date)}`].filter(Boolean).join(' · ') || 'Cliente'}
        </p>
      </div>

      {/* Contacto rápido */}
      <div className="grid grid-cols-3 gap-2 mt-5">
        <ContactBtn href={phone ? telHref(phone) : null} icon={Phone} label="Llamar" />
        <ContactBtn href={phone ? waHref(phone) : null} icon={MessageCircle} label="WhatsApp" external />
        <ContactBtn href={client.email ? mailHref(client.email) : null} icon={Mail} label="Correo" />
      </div>

      <Section title="Contacto">
        <Card className="px-4 py-1 divide-y divide-line">
          <KeyValue label="Correo" value={client.email} />
          <KeyValue label="Teléfono" value={phone} />
          <KeyValue label="Ciudad" value={[client.city, client.country].filter(Boolean).join(', ')} />
        </Card>
      </Section>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <Card className="p-4"><div className="text-[12px] text-ink-2">Viajes vendidos</div><div className="text-[22px] font-bold num">{mySold.length}</div></Card>
        <Card className="p-4"><div className="text-[12px] text-ink-2">Ventas históricas</div><div className="text-[22px] font-bold num">{money(lifetime)}</div></Card>
      </div>

      <Section title="Historial de viajes" action={<Writable cap="trips"><Button size="sm" variant="ghost" to={`/viajes/proceso/nuevo?cliente=${id}`}><Plus className="w-4 h-4" /> Cotización</Button></Writable>}>
        {mySold.length + myTrips.length === 0 ? (
          <Card className="p-4 text-sm text-ink-2">Sin viajes registrados.</Card>
        ) : (
          <List>
            {myTrips.map((t) => (
              <Row key={t.id} to={`/viajes/proceso/${t.id}`} icon={Plane} iconTone="sky" title={t.trip_name || t.destination} subtitle={`${t.destination || '—'} · ${t.start_date ? fmtRange(t.start_date, t.end_date) : 'sin fechas'}`} right={<Pill tone="sky">{stageOf(t.stage).label}</Pill>} />
            ))}
            {mySold.map((t) => (
              <Row key={t.id} to={`/viajes/vendidos/${t.id}`} icon={PlaneTakeoff} title={t.metadata?.trip_name || t.destination} subtitle={`${t.destination} · ${fmtRange(t.start_date, t.end_date)}`} right={<span className="text-[13px] font-semibold num">{money(t.total_price)}</span>} meta={<Pill tone="stone">{STATUS_CONFIG[t.status]?.label || t.status}</Pill>} />
            ))}
          </List>
        )}
      </Section>

      <Section title={`Familiares y acompañantes (${companions.length})`}>
        {companions.length === 0 ? (
          <Card className="p-4 text-sm text-ink-2">Sin acompañantes registrados.</Card>
        ) : (
          <List>
            {companions.map((c, i) => (
              <Row
                key={i}
                leading={<Avatar name={`${c.first_name} ${c.last_name}`} size={36} />}
                title={`${c.first_name || ''} ${c.last_name || ''}`.trim()}
                subtitle={[c.relationship, c.birth_date && `Nac. ${fmtDate(c.birth_date)}`, c.passport_expiry && `Pasaporte vence ${fmtDate(c.passport_expiry)}`].filter(Boolean).join(' · ')}
                chevron={false}
              />
            ))}
          </List>
        )}
      </Section>

      <Section title="Preferencias de viaje">
        {prefs.length === 0 ? (
          <Card className="p-4 text-sm text-ink-2 flex items-center gap-2"><Heart className="w-4 h-4" /> Sin preferencias registradas.</Card>
        ) : (
          <Card className="px-4 py-1 divide-y divide-line">
            {prefs.map(([k, v]) => <KeyValue key={k} label={PREF_LABELS[k] || k} value={v === true ? 'Sí' : String(v)} />)}
          </Card>
        )}
      </Section>

      <Section title="Documentos">
        {docsQ.isLoading ? <Skeleton className="h-16" /> : (docsQ.data || []).length === 0 ? (
          <Card className="p-4 text-sm text-ink-2">Sin documentos. Puedes subirlos desde el CRM de escritorio.</Card>
        ) : (
          <List>
            {docsQ.data.map((d) => (
              <Row key={d.id} icon={FileText} title={d.document_type === 'visa' ? 'Visa' : 'Pasaporte'} subtitle={d.expiry_date ? `Vence ${fmtDate(d.expiry_date)}` : 'Sin fecha de vencimiento'} href={d.file_url || undefined} chevron={!!d.file_url} />
            ))}
          </List>
        )}
      </Section>

      {client.notes ? (
        <Section title="Notas">
          <Card className="p-4 text-[14px] text-ink whitespace-pre-wrap flex gap-2"><StickyNote className="w-4 h-4 text-ink-3 shrink-0 mt-0.5" />{client.notes}</Card>
        </Section>
      ) : null}
    </Screen>
  );
}

function ContactBtn({ href, icon: Icon, label, external }) {
  const cls = 'flex flex-col items-center justify-center gap-1 h-16 rounded-2xl border hairline bg-white text-[12px] font-semibold pressable';
  if (!href) return <div className={`${cls} opacity-40`}><Icon className="w-5 h-5 text-nomad" />{label}</div>;
  return (
    <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} className={cls}>
      <Icon className="w-5 h-5 text-nomad" />{label}
    </a>
  );
}
