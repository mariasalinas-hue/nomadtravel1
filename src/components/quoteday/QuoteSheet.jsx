import { useRef, useEffect, useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabaseAPI } from '@/api/supabaseClient';
import { Save, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import { rulesFor, grossFromNet, commissionOf } from '@/lib/quoteEngine';
import UniverSheet from './UniverSheet';
import ServiceEditorModal from './ServiceEditorModal';
import { buildQuoteSheetTemplate, SHEET_COL_MAP, linkedService } from './quoteSheetTemplate';

const SVC_COLS = ['type', 'name', 'description', 'supplier', 'price_mode', 'net', 'gross', 'commission', 'nights', 'rooms', 'breakfast', 'sort_order', 'quote_day_id', 'meta'];
const pickSvc = (s) => {
  const o = {};
  SVC_COLS.forEach(k => {
    if (k === 'meta') { if (s.meta && typeof s.meta === 'object' && Object.keys(s.meta).length) o.meta = s.meta; }
    else o[k] = s[k] ?? null;
  });
  return o;
};

// Vista "Hoja" con puente a fichas: doble-clic en una celda de servicio abre la ficha
// (ServiceEditorModal); al editar, el bruto se escribe en la celda y los totales viven.
export default function QuoteSheet({ quote }) {
  const sheetRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const rules = useMemo(() => rulesFor(quote), [quote]);
  const pax = quote.pax || 1;

  // Días con servicios (para mapear celdas ↔ servicios y sembrar la hoja).
  const { data: loaded, isLoading } = useQuery({
    queryKey: ['quoteSheetFull', quote.id],
    queryFn: async () => {
      const dayRows = await supabaseAPI.entities.QuoteDay.filter({ quote_id: quote.id });
      const ids = dayRows.map(d => d.id);
      let services = [];
      if (ids.length) {
        const all = await supabaseAPI.entities.QuoteService.list();
        services = all.filter(s => ids.includes(s.quote_day_id));
      }
      return [...dayRows].sort((a, b) => a.day_index - b.day_index).map(d => ({
        ...d, services: services.filter(s => s.quote_day_id === d.id).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
      }));
    },
    refetchOnWindowFocus: false,
  });

  const [days, setDays] = useState(null);
  const daysRef = useRef([]);
  useEffect(() => { daysRef.current = days || []; }, [days]);
  useEffect(() => { if (loaded && days === null) setDays(loaded); }, [loaded, days]);

  // Workbook inicial (una sola vez): hoja guardada o plantilla sembrada con los días.
  const initialRef = useRef(null);
  if (initialRef.current === null && (quote.sheet_data || loaded)) {
    initialRef.current = quote.sheet_data || buildQuoteSheetTemplate(quote, loaded || []);
  }

  const [active, setActive] = useState(null); // { serviceId, row, col }
  const editing = useMemo(() => {
    if (!active || !days) return null;
    for (const d of days) { const s = d.services.find(x => x.id === active.serviceId); if (s) return s; }
    return null;
  }, [active, days]);

  const onCellActivate = async (row, col) => {
    const map = SHEET_COL_MAP[col];
    const day = daysRef.current[row - 1]; // fila 0 = encabezado
    if (!map || !day) return;
    let svc = linkedService(day, map.type, map.slot);
    if (!svc) {
      const sort_order = day.services?.length ? Math.max(...day.services.map(s => s.sort_order || 0)) + 1 : 0;
      const base = { quote_day_id: day.id, type: map.type, name: '', description: '', supplier: '', price_mode: 'gross', net: null, gross: null, commission: 0, sort_order, meta: {} };
      if (map.type === 'hotel') { base.nights = 1; base.rooms = Math.ceil(pax / 2); base.breakfast = false; }
      try {
        svc = await supabaseAPI.entities.QuoteService.create(base);
        setDays(prev => prev.map(d => d.id === day.id ? { ...d, services: [...d.services, svc] } : d));
      } catch (e) { toast.error(`No se pudo crear: ${e?.message || 'error'}`); return; }
    }
    setActive({ serviceId: svc.id, row, col });
  };

  const updateService = (serviceId, patch) => {
    let saved = null;
    setDays(prev => prev.map(d => ({
      ...d,
      services: d.services.map(s => {
        if (s.id !== serviceId) return s;
        const n = { ...s, ...patch };
        if (n.price_mode === 'net' && !('gross' in patch) && (('net' in patch) || ('price_mode' in patch) || ('nights' in patch))) {
          n.gross = Math.round(grossFromNet(n, rules, pax));
        }
        n.commission = commissionOf(n);
        saved = n;
        return n;
      }),
    })));
    if (saved) {
      supabaseAPI.entities.QuoteService.update(serviceId, pickSvc(saved)).catch((e) => toast.error(`No se pudo guardar: ${e?.message || 'error'}`));
      if (active) sheetRef.current?.setCell(active.row, active.col, Number(saved.gross) || 0);
    }
  };

  const deleteService = (serviceId) => {
    setDays(prev => prev.map(d => ({ ...d, services: d.services.filter(s => s.id !== serviceId) })));
    supabaseAPI.entities.QuoteService.delete(serviceId).catch(() => {});
    if (active) sheetRef.current?.setCell(active.row, active.col, '');
    setActive(null);
  };

  const persist = async (silent) => {
    const snap = sheetRef.current?.snapshot();
    if (!snap) return;
    if (!silent) setSaving(true);
    try {
      await supabaseAPI.entities.Quote.update(quote.id, { sheet_data: snap });
      setSavedAt(Date.now());
      if (!silent) toast.success('Hoja guardada');
    } catch (e) {
      if (!silent) toast.error(`No se pudo guardar: ${e?.message || 'corre la migración quote_sheet_data'}`);
    } finally { if (!silent) setSaving(false); }
  };
  useEffect(() => () => { persist(true); }, []);

  if (isLoading || !initialRef.current) {
    return <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 animate-spin" style={{ color: '#2E442A' }} /></div>;
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-xs text-stone-400">Doble-clic en una celda de servicio (Hotel, Vuelo, Traslado…) para abrir su ficha.</p>
        <div className="flex items-center gap-3">
          {savedAt && <span className="text-xs text-stone-400 flex items-center gap-1"><Check className="w-3 h-3 text-emerald-500" /> Guardada</span>}
          <button onClick={() => persist(false)} disabled={saving}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white px-3 py-1.5 rounded-lg disabled:opacity-60" style={{ backgroundColor: '#2E442A' }}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar hoja
          </button>
        </div>
      </div>
      <div className="h-[70vh] border border-stone-200 rounded-xl overflow-hidden">
        <UniverSheet ref={sheetRef} data={initialRef.current} onCellActivate={onCellActivate} />
      </div>

      <ServiceEditorModal
        open={!!editing}
        onOpenChange={(o) => { if (!o) setActive(null); }}
        service={editing}
        pax={pax} rules={rules}
        siblings={editing ? [editing] : []}
        onChange={(patch) => updateService(active.serviceId, patch)}
        onDelete={() => deleteService(active.serviceId)}
        onDuplicate={() => toast.message('Para duplicar u opciones usa la vista Tabla')}
        onAddOption={() => toast.message('Las opciones se manejan en la vista Tabla')}
        onSelectOption={() => {}}
        onEditSibling={() => {}}
      />
    </div>
  );
}
