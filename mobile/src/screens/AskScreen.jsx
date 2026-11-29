// Ask CRM: se reutiliza TAL CUAL la página del CRM (src/pages/AskCrm.jsx), que llama a la
// edge function `askCrm`. En móvil corre siempre en vista de agente (ver dev/layoutShim.jsx).
// No se agregan funciones nuevas de IA en esta versión.
import React from 'react';
import AskCrm from '@/pages/AskCrm';
import { Screen } from '@m/components/ui';

export default function AskScreen() {
  return (
    <Screen title="Pregúntale a tu CRM" back>
      <div className="[&_h1]:hidden [&_h1+p]:text-[13px] [&_textarea]:text-[16px]">
        <AskCrm />
      </div>
    </Screen>
  );
}
