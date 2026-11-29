import React from 'react';
import { Sparkles } from 'lucide-react';
import { Screen, List, Row, Section, Avatar, Card } from '@m/components/ui';
import { MORE_ITEMS } from '@m/app/AppShell';
import { useAgent } from '@m/data/queries';

export default function MoreScreen() {
  const { agent } = useAgent();
  return (
    <Screen title="Más">
      <Card to="/mas/ajustes" className="p-4 flex items-center gap-3">
        <Avatar name={agent?.full_name} size={48} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{agent?.full_name}</div>
          <div className="text-[13px] text-ink-2 truncate">{agent?.email}</div>
        </div>
      </Card>
      <Section title="Mi trabajo">
        <List>
          {MORE_ITEMS.filter((i) => i.to !== '/mas/ajustes').map((i) => <Row key={i.to} to={i.to} icon={i.icon} title={i.label} />)}
        </List>
      </Section>
      <Section title="Asistente">
        <List>
          <Row to="/ask" icon={Sparkles} iconTone="gold" title="Pregúntale a tu CRM" subtitle="Consulta tus ventas y viajes en lenguaje natural" />
        </List>
      </Section>
      <Section title="App">
        <List>
          {MORE_ITEMS.filter((i) => i.to === '/mas/ajustes').map((i) => <Row key={i.to} to={i.to} icon={i.icon} iconTone="stone" title={i.label} />)}
        </List>
      </Section>
    </Screen>
  );
}
