// Vista dividida lista/detalle.
//  - iPhone e iPad vertical: se muestra la lista, o el detalle a pantalla completa.
//  - iPad horizontal (≥ 1024px): lista a la izquierda y detalle a la derecha.
import React from 'react';
import { Outlet, useOutlet } from 'react-router-dom';
import { MousePointerClick } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function SplitView({ list, emptyText = 'Selecciona un elemento de la lista' }) {
  const outlet = useOutlet();
  const hasDetail = !!outlet;
  return (
    <div className="lg:flex lg:h-[100dvh]">
      <div className={cn('lg:w-[380px] xl:w-[420px] lg:shrink-0 lg:border-r hairline lg:overflow-y-auto', hasDetail && 'hidden lg:block')}>{list}</div>
      <div className={cn('flex-1 min-w-0 lg:overflow-y-auto', !hasDetail && 'hidden lg:block')}>
        {hasDetail ? (
          <Outlet />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-ink-3 gap-2">
            <MousePointerClick className="w-8 h-8" />
            <p className="text-sm">{emptyText}</p>
          </div>
        )}
      </div>
    </div>
  );
}
