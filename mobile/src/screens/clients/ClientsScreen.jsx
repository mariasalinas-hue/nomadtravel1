import React, { useMemo, useState } from 'react';
import { Writable } from '@m/lib/mode';
import { useMatch } from 'react-router-dom';
import { UserPlus, Users } from 'lucide-react';
import SplitView from '@m/components/SplitView';
import { Screen, SearchBar, List, Row, Avatar, ListSkeleton, ErrorState, Empty, IconButton, Button } from '@m/components/ui';
import { useMyClients, useMySoldTrips } from '@m/data/queries';
import { clientFullName } from '@m/shared/logic/trips';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function ClientsScreen() {
  const [q, setQ] = useState('');
  const { data: clients = [], isLoading, error, refetch } = useMyClients();
  const { data: soldTrips = [] } = useMySoldTrips();
  const match = useMatch('/clientes/:id');
  const activeId = match?.params?.id;

  const tripsByClient = useMemo(() => {
    const m = {};
    soldTrips.forEach((t) => { m[t.client_id] = (m[t.client_id] || 0) + 1; });
    return m;
  }, [soldTrips]);

  const filtered = useMemo(() => {
    const nq = norm(q);
    return clients
      .filter((c) => !nq || norm(`${clientFullName(c)} ${c.email} ${c.phone}`).includes(nq) || norm(c.companions?.map((x) => `${x.first_name} ${x.last_name}`).join(' ')).includes(nq))
      .sort((a, b) => clientFullName(a).localeCompare(clientFullName(b)));
  }, [clients, q]);

  const list = (
    <Screen title="Clientes" subtitle={`${clients.length} clientes`} actions={<Writable cap="clients"><IconButton icon={UserPlus} label="Nuevo cliente" to="/clientes/nuevo" /></Writable>}>
      <div className="pb-3">
        <SearchBar value={q} onChange={setQ} placeholder="Nombre, correo, teléfono o acompañante" />
      </div>
      {error ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <ListSkeleton rows={8} /> : filtered.length === 0 ? (
        <Empty icon={Users} title={q ? 'Sin resultados' : 'Aún no tienes clientes'} text={q ? 'Prueba con otro nombre.' : 'Crea tu primer cliente.'} action={<Writable cap="clients"><Button to="/clientes/nuevo"><UserPlus className="w-4 h-4" /> Nuevo cliente</Button></Writable>} />
      ) : (
        <List>
          {filtered.map((c) => (
            <Row
              key={c.id}
              to={`/clientes/${c.id}`}
              active={c.id === activeId}
              leading={<Avatar name={clientFullName(c)} />}
              title={clientFullName(c)}
              subtitle={[c.email, c.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
              right={tripsByClient[c.id] ? <span className="text-[12px] text-ink-3">{tripsByClient[c.id]} viaje{tripsByClient[c.id] > 1 ? 's' : ''}</span> : null}
            />
          ))}
        </List>
      )}
    </Screen>
  );

  return <SplitView list={list} emptyText="Selecciona un cliente" />;
}
