import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { createUniver, defaultTheme, LocaleType, merge } from '@univerjs/presets';
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import esES from '@univerjs/preset-sheets-core/locales/es-ES';
import '@univerjs/preset-sheets-core/lib/index.css';

// Hoja de cálculo tipo Excel (Univer). Expone snapshot() y setCell(row,col,v), y
// avisa onCellActivate(row,col) al hacer doble-clic en una celda (para abrir ficha).
const UniverSheet = forwardRef(function UniverSheet({ data, onCellActivate }, ref) {
  const containerRef = useRef(null);
  const univerRef = useRef(null);
  const apiRef = useRef(null);
  const activateRef = useRef(onCellActivate);
  useEffect(() => { activateRef.current = onCellActivate; });

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const { univer, univerAPI } = createUniver({
      locale: LocaleType.ES_ES,
      locales: { [LocaleType.ES_ES]: merge({}, esES) },
      theme: defaultTheme,
      presets: [UniverSheetsCorePreset({ container: containerRef.current })],
    });
    univerRef.current = univer;
    apiRef.current = univerAPI;
    univerAPI.createWorkbook(data);

    // Doble-clic = dos CellClicked en la misma celda en <450ms.
    const last = { row: -1, col: -1, t: 0 };
    let disposer;
    try {
      disposer = univerAPI.addEvent(univerAPI.Event.CellClicked, (p) => {
        const now = Date.now();
        if (p.row === last.row && p.column === last.col && now - last.t < 450) {
          last.t = 0;
          activateRef.current?.(p.row, p.column);
        } else {
          last.row = p.row; last.col = p.column; last.t = now;
        }
      });
    } catch { /* evento no disponible */ }

    return () => {
      try { disposer?.dispose?.(); } catch { /* noop */ }
      try { univer.dispose(); } catch { /* noop */ }
      univerRef.current = null;
      apiRef.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    snapshot: () => {
      try { return apiRef.current?.getActiveWorkbook()?.save() || null; } catch { return null; }
    },
    setCell: (row, col, value) => {
      try { apiRef.current?.getActiveWorkbook()?.getActiveSheet()?.getRange(row, col)?.setValue(value); } catch { /* noop */ }
    },
  }), []);

  return <div ref={containerRef} className="w-full h-full" />;
});

export default UniverSheet;
