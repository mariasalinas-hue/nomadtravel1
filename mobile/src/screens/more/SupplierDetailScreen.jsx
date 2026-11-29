import React from 'react';
import { useParams } from 'react-router-dom';
import { Globe, KeyRound, Mail, Phone, Star, MessageCircle } from 'lucide-react';
import { Screen, Section, Card, KeyValue, Empty, Skeleton, Pill } from '@m/components/ui';
import { useSuppliers, useSupplierContacts } from '@m/data/queries';
import { openExternal, telHref, mailHref, waHref } from '@m/lib/platform';
import { SUPPLIER_TYPES } from './SuppliersScreen';

export default function SupplierDetailScreen() {
  const { id } = useParams();
  const { data = [], isLoading } = useSuppliers();
  const s = data.find((x) => x.id === id);
  const { data: contacts = [] } = useSupplierContacts(id);

  if (isLoading) return <Screen title="Proveedor" back="/mas/proveedores"><Skeleton className="h-40" /></Screen>;
  if (!s) return <Screen title="Proveedor" back="/mas/proveedores"><Empty title="Proveedor no encontrado" /></Screen>;

  const inline = [1, 2]
    .map((n) => ({ name: s[`contact${n}_name`], phone: s[`contact${n}_phone`], email: s[`contact${n}_email`] }))
    .filter((c) => c.name || c.phone || c.email);
  const allContacts = [...contacts.sort((a, b) => (a.priority || 99) - (b.priority || 99)), ...inline];

  return (
    <Screen title={s.name} back="/mas/proveedores">
      <Card className="p-4">
        <Pill tone="stone">{SUPPLIER_TYPES[s.type] || 'Otro'}</Pill>
        <h2 className="text-[22px] font-bold tracking-tight mt-1.5">{s.name}</h2>
        {s.rating > 0 ? <div className="flex gap-0.5 mt-1">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={`w-4 h-4 ${i < s.rating ? 'fill-amber-400 text-amber-400' : 'text-line'}`} />)}</div> : null}
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button disabled={!s.website} onClick={() => openExternal(s.website)} className="h-12 rounded-xl bg-nomad-50 text-nomad font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-40"><Globe className="w-4 h-4" /> Sitio web</button>
          <button disabled={!s.agent_portal} onClick={() => openExternal(s.agent_portal)} className="h-12 rounded-xl bg-nomad text-white font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-40"><KeyRound className="w-4 h-4" /> Portal agentes</button>
        </div>
      </Card>

      <Section title="Contactos">
        {allContacts.length === 0 ? <Card className="p-4 text-sm text-ink-2">Sin contactos registrados.</Card> : (
          <div className="space-y-3">
            {allContacts.map((c, i) => (
              <Card key={c.id || i} className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">{c.name || 'Contacto'}</div>
                    {c.position ? <div className="text-[13px] text-ink-2">{c.position}</div> : null}
                  </div>
                  {c.priority === 1 ? <Pill tone="red">Emergencia</Pill> : null}
                </div>
                <div className="flex gap-2 mt-3">
                  {c.phone ? <a href={telHref(c.phone)} className="flex-1 h-10 rounded-xl border hairline flex items-center justify-center gap-1.5 text-[13px] font-semibold text-nomad"><Phone className="w-4 h-4" /> Llamar</a> : null}
                  {c.phone ? <a href={waHref(c.phone)} target="_blank" rel="noopener noreferrer" className="flex-1 h-10 rounded-xl border hairline flex items-center justify-center gap-1.5 text-[13px] font-semibold text-nomad"><MessageCircle className="w-4 h-4" /> WhatsApp</a> : null}
                  {c.email ? <a href={mailHref(c.email)} className="flex-1 h-10 rounded-xl border hairline flex items-center justify-center gap-1.5 text-[13px] font-semibold text-nomad"><Mail className="w-4 h-4" /> Correo</a> : null}
                </div>
                {c.email || c.phone ? <p className="text-[12px] text-ink-3 mt-2">{[c.email, c.phone].filter(Boolean).join(' · ')}</p> : null}
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Section title="Información">
        <Card className="px-4 py-1 divide-y divide-line">
          <KeyValue label="Destinos" value={(s.destinations || []).join(', ')} />
          <KeyValue label="Comisión" value={s.commission} />
          <KeyValue label="Moneda" value={s.currency} />
          <KeyValue label="Horario" value={s.business_hours} />
          <KeyValue label="Tiempo de respuesta" value={s.response_time} />
          <KeyValue label="Tiempo de confirmación" value={s.confirmation_time} />
          <KeyValue label="ID de agente" value={s.agent_id} mono />
        </Card>
      </Section>

      {s.policies ? <Section title="Políticas"><Card className="p-4 text-[14px] whitespace-pre-wrap">{s.policies}</Card></Section> : null}
      {s.internal_notes ? <Section title="Notas internas"><Card className="p-4 text-[14px] whitespace-pre-wrap">{s.internal_notes}</Card></Section> : null}
    </Screen>
  );
}
