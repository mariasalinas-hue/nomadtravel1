import React, { useMemo, useState } from 'react';
import { useMatch } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import SplitView from '@m/components/SplitView';
import { Screen, SearchBar, Chips, List, Row, ListSkeleton, ErrorState, Empty, Pill } from '@m/components/ui';
import { useSuppliers } from '@m/data/queries';

// Mismas categorías que src/pages/Suppliers.jsx (SUPPLIER_TYPES)
export const SUPPLIER_TYPES = {
  dmc: 'DMC',
  hotel_directo: 'Hotel directo',
  cadena_hotelera: 'Cadena hotelera',
  aerolinea: 'Aerolínea',
  plataforma: 'Plataforma',
  transporte: 'Transporte',
  tours: 'Tours / Actividades',
  agencia_representante: 'Agencia representante',
  otro: 'Otro',
};

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function SuppliersScreen() {
  const { data = [], isLoading, error, refetch } = useSuppliers();
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const match = useMatch('/mas/proveedores/:id');

  const list = useMemo(() => {
    const nq = norm(q);
    return data
      .filter((s) => type === 'all' || s.type === type)
      .filter((s) => !nq || norm(`${s.name} ${(s.destinations || []).join(' ')} ${s.contact1_name}`).includes(nq))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [data, q, type]);

  const present = new Set(data.map((s) => s.type));
  const content = (
    <Screen title="Proveedores" back="/mas" subtitle={`${data.length} proveedores`}>
      <SearchBar value={q} onChange={setQ} placeholder="Nombre, destino o contacto" />
      <div className="mt-3">
        <Chips value={type} onChange={setType} options={[{ value: 'all', label: 'Todos' }, ...Object.entries(SUPPLIER_TYPES).filter(([k]) => present.has(k)).map(([k, l]) => ({ value: k, label: l }))]} />
      </div>
      <div className="mt-3">
        {error ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <ListSkeleton rows={6} /> : list.length === 0 ? <Empty icon={Building2} title="Sin resultados" /> : (
          <List>
            {list.map((s) => (
              <Row key={s.id} to={`/mas/proveedores/${s.id}`} active={match?.params?.id === s.id} icon={Building2} title={s.name} subtitle={[(s.destinations || []).join(', '), s.commission && `Comisión ${s.commission}`].filter(Boolean).join(' · ') || ' '} right={<Pill tone="stone">{SUPPLIER_TYPES[s.type] || 'Otro'}</Pill>} />
            ))}
          </List>
        )}
      </div>
    </Screen>
  );
  return <SplitView list={content} emptyText="Selecciona un proveedor" />;
}
