import React from 'react';
import { FEATURES, LIMITED, LIMITED_LABEL } from '@m/lib/mode';
import { useClerk } from '@clerk/clerk-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { LogOut, Database, Info, ShieldCheck, RotateCcw } from 'lucide-react';
import { Screen, Section, Card, List, Row, Avatar, KeyValue, Button } from '@m/components/ui';
import { useAgent, useMyUserRecord } from '@m/data/queries';
import { platform } from '@m/lib/platform';
import { usePush } from '@m/lib/push';
import NotificationsSection from '@m/screens/more/NotificationsSection';


export default function SettingsScreen() {
  const { agent } = useAgent();
  const { data: userRecord } = useMyUserRecord();
  const clerk = useClerk();
  const qc = useQueryClient();
  const isDemo = __NOMAD_DATA_MODE__ === 'mock';
  const push = usePush();

  const signOut = async () => {
    await push.unregister(); // este teléfono deja de recibir avisos de esta cuenta
    qc.clear(); // no dejar datos de la sesión en memoria
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('nomad_draft:')).forEach((k) => localStorage.setItem(k, ''));
    } catch { /* noop */ }
    await clerk.signOut?.();
  };

  const resetDemo = async () => {
    const { resetMockDatabase } = await import('@m/data/mockSupabase');
    resetMockDatabase();
    qc.clear();
    toast.success('Datos de demo restablecidos');
    setTimeout(() => window.location.reload(), 400);
  };

  return (
    <Screen title="Configuración" back="/mas">
      <Card className="p-4 flex items-center gap-3">
        <Avatar name={agent?.full_name} size={52} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{agent?.full_name}</div>
          <div className="text-[13px] text-ink-2 truncate">{agent?.email}</div>
        </div>
      </Card>

      <Section title="Mi cuenta">
        <Card className="px-4 py-1 divide-y divide-line">
          <KeyValue label="% de comisión" value={`${Number(userRecord?.metadata?.agent_commission_rate) || 50}%`} />
          <KeyValue label="Meta mensual de ventas" value={userRecord?.metadata?.monthly_sales_goal ? `$${Number(userRecord.metadata.monthly_sales_goal).toLocaleString()}` : null} />
        </Card>
        <p className="text-[12px] text-ink-3 mt-2 px-1">Tu % y metas solo los puede cambiar administración desde el CRM.</p>
      </Section>

      {FEATURES.push && <NotificationsSection />}

      <Section title="App">
        <List>
          <Row icon={Info} iconTone="stone" title="Versión" right={<span className="text-[13px] text-ink-2">{__NOMAD_APP_VERSION__} · {platform()}</span>} chevron={false} />
          <Row icon={Database} iconTone={isDemo ? 'gold' : 'green'} title="Datos" right={<span className="text-[13px] text-ink-2">{isDemo ? 'Demo (ficticios)' : LIMITED ? `CRM real · ${LIMITED_LABEL.split(' · ')[0].toLowerCase()}` : 'CRM real'}</span>} chevron={false} />
          <Row icon={ShieldCheck} iconTone="stone" title="Privacidad" subtitle="Las contraseñas de proveedores no se guardan en el dispositivo" chevron={false} />
          {isDemo ? <Row icon={RotateCcw} iconTone="gold" title="Restablecer datos de demo" onClick={resetDemo} /> : null}
        </List>
      </Section>

      <Button variant="danger" block size="lg" className="mt-8" onClick={signOut}><LogOut className="w-5 h-5" /> Cerrar sesión</Button>
    </Screen>
  );
}
