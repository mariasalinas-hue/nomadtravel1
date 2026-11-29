// Credenciales de proveedores (mismo alcance que src/pages/Credentials.jsx: compartidas
// de la agencia). Medidas de protección en el dispositivo:
//   • Las contraseñas NUNCA se guardan en el dispositivo (solo en memoria, caché corta).
//   • Se muestran ocultas; revelar es temporal (15 s) y se oculta al salir de la app.
//   • Al copiar, el portapapeles se limpia a los 45 s si sigue conteniendo la contraseña.
// ⚠️ La protección real debe estar en el backend: ver AUDITORIA (hoy la tabla está abierta).
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { KeyRound, Eye, EyeOff, Copy, ExternalLink, ShieldAlert } from 'lucide-react';
import { Screen, SearchBar, Chips, Card, Empty, ListSkeleton, ErrorState, Pill } from '@m/components/ui';
import { useCredentials } from '@m/data/queries';
import { copyText, openExternal, clearClipboardIf } from '@m/lib/platform';

// Mismas categorías que CredentialForm.jsx
const CATEGORIES = {
  portal_agente: 'Portal de agente',
  aerolinea: 'Aerolínea',
  hotel: 'Hotel / Cadena',
  plataforma: 'Plataforma',
  dmc: 'DMC',
  consolidador: 'Consolidador',
  otro: 'Otro',
};
const REVEAL_MS = 15_000;
const CLIPBOARD_CLEAR_MS = 45_000;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function CredentialsScreen() {
  const { data = [], isLoading, error, refetch } = useCredentials();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [revealed, setRevealed] = useState(null);

  // Ocultar al mandar la app a segundo plano
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && setRevealed(null);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  useEffect(() => {
    if (!revealed) return undefined;
    const t = setTimeout(() => setRevealed(null), REVEAL_MS);
    return () => clearTimeout(t);
  }, [revealed]);

  const list = useMemo(() => {
    const nq = norm(q);
    return data
      .filter((c) => cat === 'all' || c.category === cat)
      .filter((c) => !nq || norm(`${c.name} ${c.website} ${c.username}`).includes(nq))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [data, q, cat]);

  const copy = async (text, label, sensitive) => {
    const ok = await copyText(text);
    if (!ok) return toast.error('No se pudo copiar');
    toast.success(`${label} copiado${sensitive ? ' · se borrará del portapapeles en 45 s' : ''}`);
    if (sensitive) setTimeout(() => clearClipboardIf(text), CLIPBOARD_CLEAR_MS);
  };

  const present = new Set(data.map((c) => c.category));

  return (
    <Screen title="Credenciales" back="/mas">
      <SearchBar value={q} onChange={setQ} placeholder="Proveedor, portal o usuario" />
      <div className="mt-3">
        <Chips value={cat} onChange={setCat} options={[{ value: 'all', label: 'Todas' }, ...Object.entries(CATEGORIES).filter(([k]) => present.has(k)).map(([k, l]) => ({ value: k, label: l }))]} />
      </div>
      <div className="mt-3 space-y-3">
        {error ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <ListSkeleton rows={4} /> : list.length === 0 ? <Empty icon={KeyRound} title="Sin credenciales" /> : (
          list.map((c) => {
            const show = revealed === c.id;
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{c.name}</div>
                    <Pill tone="stone" className="mt-1">{CATEGORIES[c.category] || 'Otro'}</Pill>
                  </div>
                  {c.website ? (
                    <button onClick={() => openExternal(c.website)} className="h-9 px-3 rounded-lg bg-nomad-50 text-nomad text-[13px] font-semibold flex items-center gap-1.5 shrink-0">
                      Abrir <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
                <div className="mt-3 space-y-2">
                  <CredRow label="Usuario" value={c.username} onCopy={() => copy(c.username, 'Usuario')} />
                  <CredRow
                    label="Contraseña"
                    value={show ? c.password : c.password ? '••••••••••' : ''}
                    mono
                    onCopy={() => copy(c.password, 'Contraseña', true)}
                    extra={
                      <button onClick={() => setRevealed(show ? null : c.id)} className="h-9 w-9 rounded-lg border hairline flex items-center justify-center text-ink-2" aria-label={show ? 'Ocultar' : 'Mostrar'}>
                        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    }
                  />
                </div>
                {c.notes ? <p className="text-[12px] text-ink-3 mt-2">{c.notes}</p> : null}
              </Card>
            );
          })
        )}
      </div>
      <p className="text-[12px] text-ink-3 mt-4 px-1 flex gap-1.5"><ShieldAlert className="w-4 h-4 shrink-0" /> Las contraseñas no se guardan en este dispositivo y se ocultan automáticamente.</p>
    </Screen>
  );
}

function CredRow({ label, value, onCopy, mono, extra }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 min-w-0 rounded-lg bg-canvas px-3 py-2">
        <div className="text-[11px] text-ink-3">{label}</div>
        <div className={`text-[14px] truncate ${mono ? 'font-mono' : ''}`}>{value || '—'}</div>
      </div>
      {extra}
      <button onClick={onCopy} disabled={!value} className="h-9 w-9 rounded-lg bg-nomad text-white flex items-center justify-center disabled:opacity-40" aria-label={`Copiar ${label}`}>
        <Copy className="w-4 h-4" />
      </button>
    </div>
  );
}
