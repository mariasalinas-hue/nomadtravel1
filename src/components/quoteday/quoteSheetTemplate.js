import { formatDate } from '@/lib/dateUtils';
import { es } from 'date-fns/locale';

// Columna (0-indexed) → tipo de servicio (y slot para traslados).
export const SHEET_COL_MAP = {
  5: { type: 'hotel' },
  6: { type: 'vuelo' },
  7: { type: 'traslado', slot: 0 },
  8: { type: 'traslado', slot: 1 },
  9: { type: 'tour' },
  10: { type: 'tren' },
  11: { type: 'crucero' },
  12: { type: 'otro' },
};

// Servicio ligado a una celda (día + tipo [+ slot]).
export function linkedService(day, type, slot) {
  const list = (day?.services || []).filter(s => s && s.id && s.type === type)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  if (slot === undefined) return list[0] || null;
  return list[slot] || null;
}

// Plantilla de la Hoja (Univer) con la misma estructura que la Tabla. Las columnas de
// servicio muestran el bruto del servicio ligado; Total por día = SUM(F:M); fila TOTAL
// al final. Se siembra con los días (con sus servicios) del viaje.
export function buildQuoteSheetTemplate(quote, days = []) {
  const header = ['Día', 'Fecha completa', 'Ciudad', 'País', 'Actividad', 'Hotel', 'Vuelo', 'Traslado 1', 'Traslado 2', 'Tour', 'Tren', 'Crucero', 'Otros', 'Total'];
  const cellData = { 0: {} };
  header.forEach((h, i) => { cellData[0][i] = { v: h, s: 'hdr' }; });

  const rows = Math.max(days.length, 1);
  for (let i = 0; i < rows; i++) {
    const r = i + 1;
    const excelRow = r + 1;
    const d = days[i];
    const row = {
      0: { v: i + 1 },
      1: { v: d?.date ? formatDate(d.date, "EEEE d MMMM yyyy", { locale: es }) : '' },
      2: { v: d?.city || '' },
      3: { v: d?.country || '' },
      4: { v: d?.activity || '' },
      13: { f: `=SUM(F${excelRow}:M${excelRow})` },
    };
    // Pre-llenar columnas de servicio con el bruto del servicio ligado.
    Object.entries(SHEET_COL_MAP).forEach(([col, { type, slot }]) => {
      const svc = d ? linkedService(d, type, slot) : null;
      const gross = Number(svc?.gross) || 0;
      if (gross) row[Number(col)] = { v: gross };
    });
    cellData[r] = row;
  }

  const totalRow = rows + 1;
  const first = 2, last = rows + 1;
  const totals = {};
  ['F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'].forEach((col, idx) => {
    totals[5 + idx] = { f: `=SUM(${col}${first}:${col}${last})`, s: 'tot' };
  });
  cellData[totalRow] = { 4: { v: 'TOTAL', s: 'tot' }, ...totals };

  return {
    id: `quote-${quote.id}`,
    name: quote.trip_name || 'Cotización',
    sheetOrder: ['s1'],
    styles: {
      hdr: { bl: 1, bg: { rgb: '#2E442A' }, cl: { rgb: '#ffffff' } },
      tot: { bl: 1 },
    },
    sheets: {
      s1: {
        id: 's1',
        name: 'Cotización',
        cellData,
        rowCount: Math.max(200, rows + 10),
        columnCount: 16,
        columnData: {
          1: { w: 170 }, 2: { w: 130 }, 3: { w: 110 }, 4: { w: 160 },
          5: { w: 90 }, 6: { w: 90 }, 7: { w: 95 }, 8: { w: 95 }, 9: { w: 85 }, 10: { w: 80 }, 11: { w: 90 }, 12: { w: 80 }, 13: { w: 100 },
        },
      },
    },
  };
}
