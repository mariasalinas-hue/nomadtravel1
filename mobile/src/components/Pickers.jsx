// Selectores en hoja inferior: búsqueda + lista grande, cómodos con una mano.
import React, { useMemo, useState } from 'react';
import { Check, ChevronRight, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { COUNTRIES } from '@/lib/countries';
import { Sheet, SearchBar, Avatar, Button } from '@m/components/ui';
import { clientFullName } from '@m/shared/logic/trips';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function PickerButton({ placeholder, value, onClick, error }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('w-full h-12 px-3.5 rounded-xl bg-white border flex items-center justify-between text-left', error ? 'border-red-300' : 'hairline')}
    >
      <span className={cn('truncate', !value && 'text-ink-3')}>{value || placeholder}</span>
      <ChevronRight className="w-4 h-4 text-ink-3 shrink-0" />
    </button>
  );
}

export function ClientPicker({ clients, value, onChange, error, allowCreate = true }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const selected = clients.find((c) => c.id === value);
  const list = useMemo(() => {
    const nq = norm(q);
    return clients
      .filter((c) => !nq || norm(`${clientFullName(c)} ${c.email} ${c.phone}`).includes(nq))
      .sort((a, b) => clientFullName(a).localeCompare(clientFullName(b)))
      .slice(0, 80);
  }, [clients, q]);

  return (
    <>
      <PickerButton placeholder="Buscar cliente…" value={selected ? clientFullName(selected) : ''} onClick={() => setOpen(true)} error={error} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Cliente">
        <SearchBar value={q} onChange={setQ} placeholder="Nombre, correo o teléfono" />
        <div className="mt-3 divide-y divide-line">
          {list.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => { onChange(c.id, c); setOpen(false); }}
              className="w-full flex items-center gap-3 py-3 text-left active:bg-nomad-50"
            >
              <Avatar name={clientFullName(c)} size={36} />
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-medium truncate">{clientFullName(c)}</div>
                <div className="text-[12px] text-ink-3 truncate">{c.email || c.phone}</div>
              </div>
              {c.id === value ? <Check className="w-5 h-5 text-nomad" /> : null}
            </button>
          ))}
          {list.length === 0 ? <p className="py-6 text-center text-sm text-ink-3">Sin resultados</p> : null}
        </div>
        {allowCreate ? (
          <Button variant="secondary" block className="mt-3" to="/clientes/nuevo"><UserPlus className="w-4 h-4" /> Crear cliente nuevo</Button>
        ) : null}
      </Sheet>
    </>
  );
}

// Destino: mismo formato que TripForm del CRM (nombres de países separados por coma)
export function CountryPicker({ value, onChange, error }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const selected = useMemo(() => String(value || '').split(',').map((s) => s.trim()).filter(Boolean), [value]);
  const list = useMemo(() => {
    const nq = norm(q);
    return COUNTRIES.filter((c) => !nq || norm(c.name).includes(nq)).slice(0, 60);
  }, [q]);
  const toggle = (name) => {
    const next = selected.includes(name) ? selected.filter((s) => s !== name) : [...selected, name];
    onChange(next.join(', '));
  };
  return (
    <>
      <PickerButton placeholder="Seleccionar país(es)…" value={selected.join(', ')} onClick={() => setOpen(true)} error={error} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Destino" footer={<Button block className="my-2" onClick={() => setOpen(false)}>Listo{selected.length ? ` (${selected.length})` : ''}</Button>}>
        <SearchBar value={q} onChange={setQ} placeholder="Buscar país" />
        {selected.length ? (
          <div className="flex flex-wrap gap-2 mt-3">
            {selected.map((s) => (
              <button key={s} onClick={() => toggle(s)} className="h-8 px-3 rounded-full bg-nomad text-white text-[13px] font-semibold">{s} ✕</button>
            ))}
          </div>
        ) : null}
        <div className="mt-2 divide-y divide-line">
          {list.map((c) => (
            <button key={c.code} type="button" onClick={() => toggle(c.name)} className="w-full flex items-center justify-between py-3 text-left active:bg-nomad-50">
              <span className="text-[15px]">{c.name}<span className="text-ink-3 text-[12px] ml-2">{c.region}</span></span>
              {selected.includes(c.name) ? <Check className="w-5 h-5 text-nomad" /> : null}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

// Selector con búsqueda para catálogos largos (aerolíneas, cadenas, navieras).
export function OptionPicker({ options, value, onChange, placeholder = 'Seleccionar…', title, error }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const opts = useMemo(() => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)), [options]);
  const selected = opts.find((o) => o.value === value);
  const list = useMemo(() => {
    const nq = norm(q);
    return opts.filter((o) => !nq || norm(o.label).includes(nq));
  }, [opts, q]);
  return (
    <>
      <PickerButton placeholder={placeholder} value={selected?.label || value || ''} onClick={() => setOpen(true)} error={error} />
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        {opts.length > 8 ? <SearchBar value={q} onChange={setQ} placeholder="Buscar" /> : null}
        <div className="mt-2 divide-y divide-line">
          {list.map((o) => (
            <button key={o.value} type="button" onClick={() => { onChange(o.value); setOpen(false); setQ(''); }} className="w-full flex items-center justify-between py-3 text-left active:bg-nomad-50">
              <span className="text-[15px]">{o.label}</span>
              {o.value === value ? <Check className="w-5 h-5 text-nomad" /> : null}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

export { Link };
