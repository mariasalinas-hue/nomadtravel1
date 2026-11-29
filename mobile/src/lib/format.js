import { format, formatDistanceToNowStrict } from 'date-fns';
import { es } from 'date-fns/locale';
import { parseLocalDate } from '@/components/utils/dateHelpers';

export const money = (n, opts = {}) => {
  const v = Number(n) || 0;
  return `$${v.toLocaleString('en-US', { maximumFractionDigits: opts.decimals ?? 0, minimumFractionDigits: opts.decimals ?? 0 })}`;
};

export const moneyShort = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 10_000) return `$${Math.round(v / 1000)}k`;
  return money(v);
};

export const fmtDate = (value, pattern = 'd MMM yyyy') => {
  const d = value instanceof Date ? value : parseLocalDate(value);
  if (!d || isNaN(d.getTime())) return '—';
  return format(d, pattern, { locale: es });
};

export const fmtRange = (a, b) => {
  const da = parseLocalDate(a);
  const db = parseLocalDate(b);
  if (!da) return '—';
  if (!db) return fmtDate(da);
  if (da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth())
    return `${format(da, 'd', { locale: es })}–${format(db, 'd MMM yyyy', { locale: es })}`;
  if (da.getFullYear() === db.getFullYear()) return `${format(da, 'd MMM', { locale: es })} – ${format(db, 'd MMM yyyy', { locale: es })}`;
  return `${fmtDate(da)} – ${fmtDate(db)}`;
};

export const relDays = (n) => {
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  if (n < 0) return `Hace ${Math.abs(n)} días`;
  return `En ${n} días`;
};

export const ago = (iso) => {
  try {
    return formatDistanceToNowStrict(new Date(iso), { locale: es, addSuffix: true });
  } catch {
    return '';
  }
};

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '·';

export const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
