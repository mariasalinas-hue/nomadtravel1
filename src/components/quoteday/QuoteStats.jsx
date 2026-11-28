import { money, commissionOf, TYPE_ORDER, SERVICE_TYPES } from '@/lib/quoteEngine';
import { TYPE_UI } from './ServiceCard';
import { MapPin, Globe, Briefcase, AlertCircle } from 'lucide-react';

// Pestaña "Estadísticas" del viaje: revenue por tipo, gasto por tipo y composición.
export default function QuoteStats({ quote, days }) {
  const byType = {};
  TYPE_ORDER.forEach(t => { byType[t] = { gross: 0, commission: 0, count: 0 }; });
  let sum = 0, commission = 0, pending = 0, servicesCount = 0;
  const suppliers = new Set();
  days.forEach(d => (d.services || []).forEach(s => {
    if (!s) return;
    const g = Number(s.gross) || 0;
    const c = commissionOf(s);
    if (!byType[s.type]) byType[s.type] = { gross: 0, commission: 0, count: 0 };
    byType[s.type].gross += g; byType[s.type].commission += c; byType[s.type].count += 1;
    sum += g; commission += c; servicesCount += 1;
    if (!(g > 0)) pending += 1;
    if (s.supplier) suppliers.add(s.supplier);
  }));

  const pax = quote.pax || 1;
  const nights = Math.max(0, days.length - 1);
  const margin = sum > 0 ? (commission / sum) * 100 : 0;
  const cities = [...new Set(days.map(d => d.city).filter(Boolean))];
  const countries = [...new Set(days.map(d => d.country).filter(Boolean))];
  const grossTypes = TYPE_ORDER.filter(t => byType[t]?.gross > 0);
  const commTypes = TYPE_ORDER.filter(t => byType[t]?.commission > 0);
  const maxGross = Math.max(1, ...grossTypes.map(t => byType[t].gross));
  const maxComm = Math.max(1, ...commTypes.map(t => byType[t].commission));

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Resumen compacto */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-stone-500">
        <span>{days.length} días · {nights} noches · {pax} pax</span>
        <span>{servicesCount} servicio{servicesCount === 1 ? '' : 's'}</span>
        {pending > 0 && <span className="flex items-center gap-1 text-orange-500"><AlertCircle className="w-3.5 h-3.5" /> {pending} con precio pendiente</span>}
      </div>

      {/* Revenue por tipo */}
      <Section title="Revenue por tipo" right={<RightNum label={`comisión · ${margin.toFixed(1)}% margen`} value={money(commission)} />}>
        {commTypes.length === 0 ? <Empty>Aún no hay comisión calculada.</Empty> : commTypes.map(t => (
          <Bar key={t} label={SERVICE_TYPES[t]?.label || t} value={byType[t].commission} max={maxComm} total={commission}
            color={TYPE_UI[t]?.accent || '#3f6b58'} Icon={TYPE_UI[t]?.Icon} />
        ))}
      </Section>

      {/* Gasto por tipo */}
      <Section title="Gasto por tipo" right={<RightNum label={`total · ${money(pax ? sum / pax : 0)} por persona`} value={money(sum)} />}>
        {grossTypes.length === 0 ? <Empty>Aún no hay importes capturados.</Empty> : grossTypes.map(t => (
          <Bar key={t} label={SERVICE_TYPES[t]?.label || t} value={byType[t].gross} max={maxGross} total={sum}
            color={TYPE_UI[t]?.accent || '#C9A84C'} Icon={TYPE_UI[t]?.Icon} />
        ))}
      </Section>

      {/* Composición del viaje */}
      <Section title="Composición del viaje">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <Mini label="Días" value={days.length} />
          <Mini label="Noches" value={nights} />
          <Mini label="Pax" value={pax} />
          <Mini label="Servicios" value={servicesCount} />
        </div>
        <ChipRow icon={MapPin} title="Ciudades" items={cities} empty="Sin ciudades aún" />
        <ChipRow icon={Globe} title="Países" items={countries} empty="Sin países aún" />
        <ChipRow icon={Briefcase} title="Proveedores" items={[...suppliers]} empty="Sin proveedores capturados" />
      </Section>
    </div>
  );
}

function Section({ title, right, children }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b border-stone-100">
        <h3 className="text-sm font-semibold text-stone-800">{title}</h3>
        {right}
      </header>
      <div className="p-4 space-y-2.5">{children}</div>
    </section>
  );
}

function RightNum({ label, value }) {
  return (
    <div className="text-right">
      <p className="text-base font-bold tabular-nums" style={{ color: '#2E442A' }}>{value}</p>
      <p className="text-[10px] text-stone-400">{label}</p>
    </div>
  );
}

function Bar({ label, value, max, total, color, Icon }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  const w = max > 0 ? (value / max) * 100 : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="w-28 flex items-center gap-1.5 flex-shrink-0 text-sm text-stone-600">
        {Icon && <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color }} />}<span className="truncate">{label}</span>
      </div>
      <div className="flex-1 h-5 rounded-full bg-stone-100 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${w}%`, backgroundColor: color, opacity: 0.85 }} />
      </div>
      <div className="w-28 text-right flex-shrink-0 text-sm tabular-nums">
        <span className="font-medium text-stone-700">{money(value)}</span>
        <span className="text-[11px] text-stone-400 ml-1">{pct.toFixed(0)}%</span>
      </div>
    </div>
  );
}

function Mini({ label, value }) {
  return (
    <div className="rounded-xl border border-stone-100 bg-stone-50/50 px-3 py-2 text-center">
      <p className="text-xl font-bold tabular-nums" style={{ color: '#2E442A' }}>{value}</p>
      <p className="text-[10px] text-stone-400 uppercase tracking-wider">{label}</p>
    </div>
  );
}

function ChipRow({ icon: Icon, title, items, empty }) {
  return (
    <div className="flex items-start gap-2 py-1.5">
      <Icon className="w-4 h-4 text-stone-400 mt-1 flex-shrink-0" />
      <div className="min-w-0">
        <p className="text-[11px] text-stone-400">{title}</p>
        {items.length === 0 ? (
          <p className="text-sm text-stone-300 italic">{empty}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {items.map((it, i) => <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">{it}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}

function Empty({ children }) { return <p className="text-sm text-stone-400 italic py-2">{children}</p>; }
