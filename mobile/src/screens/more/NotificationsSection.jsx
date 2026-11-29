import React, { useState } from 'react';
import { toast } from 'sonner';
import { BellRing, BellOff, Send } from 'lucide-react';
import { Section, Card, Button, Switch, Pill } from '@m/components/ui';
import { usePush, PUSH_CATEGORIES } from '@m/lib/push';

const STATUS = {
  unavailable: { label: 'Solo en la app instalada', tone: 'stone' },
  checking: { label: 'Revisando…', tone: 'stone' },
  prompt: { label: 'Desactivadas', tone: 'gold' },
  denied: { label: 'Bloqueadas en iOS', tone: 'red' },
  granted: { label: 'Conectando…', tone: 'sky' },
  registered: { label: 'Activadas', tone: 'green' },
  error: { label: 'Error', tone: 'red' },
};

export default function NotificationsSection() {
  const { status, prefs, error, enable, setPref, sendTest } = usePush();
  const [testing, setTesting] = useState(false);
  const st = STATUS[status] || STATUS.unavailable;
  const editable = status === 'registered';

  const test = async () => {
    setTesting(true);
    try {
      await sendTest();
      toast.success('Notificación de prueba enviada');
    } catch (e) {
      toast.error(`No se pudo enviar. ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <Section title="Notificaciones">
      <Card className="p-4">
        <div className="flex items-center gap-3">
          {status === 'denied' ? <BellOff className="w-5 h-5 text-red-500" /> : <BellRing className="w-5 h-5 text-nomad" />}
          <div className="flex-1 font-semibold text-[15px]">Notificaciones push</div>
          <Pill tone={st.tone}>{st.label}</Pill>
        </div>
        {status === 'unavailable' ? (
          <p className="text-[12px] text-ink-3 mt-2">Se activan desde la app instalada en tu iPhone o iPad (TestFlight). Aquí puedes ver qué avisos vas a recibir.</p>
        ) : null}
        {status === 'denied' ? (
          <p className="text-[12px] text-ink-2 mt-2">Las bloqueaste en iOS. Para activarlas: Ajustes del iPhone → Nomad App → Notificaciones.</p>
        ) : null}
        {status === 'error' && error ? <p className="text-[12px] text-red-600 mt-2">{error}</p> : null}
        {status === 'prompt' ? <Button block className="mt-3" onClick={enable}>Activar notificaciones</Button> : null}

        <div className="mt-3 divide-y divide-line">
          {PUSH_CATEGORIES.map((c) => (
            <div key={c.key} className="flex items-center gap-3 py-3">
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-medium">{c.label}</div>
                <div className="text-[12px] text-ink-3">{c.hint}</div>
              </div>
              <Switch checked={prefs[c.key] !== false} onChange={(v) => setPref(c.key, v)} disabled={!editable} label={c.label} />
            </div>
          ))}
        </div>
        {editable ? (
          <Button variant="secondary" block className="mt-2" loading={testing} onClick={test}><Send className="w-4 h-4" /> Enviar notificación de prueba</Button>
        ) : null}
      </Card>
    </Section>
  );
}
