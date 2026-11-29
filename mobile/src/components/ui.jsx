// Kit de interfaz de Nomad App: piezas pequeñas y consistentes, pensadas para el dedo
// (áreas táctiles ≥ 44px), áreas seguras de iOS y lectura rápida.
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Loader2, AlertCircle, RefreshCw, Search, X, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { initials } from '@m/lib/format';

/* ------------------------------ Estructura ------------------------------ */

export function Screen({ title, subtitle, back, actions, children, className, bleed = false, footer }) {
  const navigate = useNavigate();
  const goBack = () => (typeof back === 'string' ? navigate(back) : navigate(-1));
  return (
    <div className="min-h-full flex flex-col">
      <header className="sticky top-0 z-20 bg-canvas/85 backdrop-blur-xl" style={{ paddingTop: 'var(--sat)' }}>
        <div className="flex items-center gap-2 px-4 h-12 lg:h-14">
          {back ? (
            <button onClick={goBack} className="-ml-2 h-11 w-11 flex items-center justify-center rounded-full text-nomad active:bg-nomad-100" aria-label="Regresar">
              <ChevronLeft className="w-6 h-6" />
            </button>
          ) : null}
          <div className="flex-1 min-w-0">
            {back ? <h1 className="text-[17px] font-semibold truncate">{title}</h1> : null}
          </div>
          <div className="flex items-center gap-1">{actions}</div>
        </div>
        {!back && (
          <div className="px-4 pb-3">
            <h1 className="text-[28px] leading-tight font-bold tracking-tight text-ink">{title}</h1>
            {subtitle ? <p className="text-sm text-ink-2 mt-0.5">{subtitle}</p> : null}
          </div>
        )}
      </header>
      <main
        className={cn('flex-1', bleed ? '' : 'px-4', footer ? 'pb-6' : 'pb-[calc(var(--tabbar-h)+var(--sab)+88px)] md:pb-10', className)}
      >
        {children}
      </main>
      {footer}
    </div>
  );
}

export function Section({ title, action, children, className }) {
  return (
    <section className={cn('mt-6', className)}>
      {(title || action) && (
        <div className="flex items-end justify-between mb-2 px-1">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-ink-3">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ className, children, onClick, to }) {
  const cls = cn('bg-white rounded-2xl border hairline shadow-card', (onClick || to) && 'pressable', className);
  if (to) return <Link to={to} className={cn(cls, 'block')}>{children}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cn(cls, 'block w-full text-left')}>{children}</button>;
  return <div className={cls}>{children}</div>;
}

export function List({ children, className }) {
  return <div className={cn('bg-white rounded-2xl border hairline shadow-card divide-y divide-line overflow-hidden', className)}>{children}</div>;
}

export function Row({ icon: Icon, iconTone = 'nomad', leading, title, subtitle, meta, right, to, onClick, href, chevron, className, active }) {
  const content = (
    <div className={cn('flex items-center gap-3 px-4 py-3 min-h-[56px]', active && 'bg-nomad-50', className)}>
      {leading || (Icon ? <IconBadge icon={Icon} tone={iconTone} /> : null)}
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-medium text-ink truncate">{title}</div>
        {subtitle ? <div className="text-[13px] text-ink-2 truncate mt-0.5">{subtitle}</div> : null}
        {meta ? <div className="mt-1">{meta}</div> : null}
      </div>
      {right ? <div className="text-right shrink-0">{right}</div> : null}
      {(chevron ?? !!(to || onClick)) && <ChevronRight className="w-4 h-4 text-ink-3 shrink-0" />}
    </div>
  );
  if (to) return <Link to={to} className="block active:bg-nomad-50">{content}</Link>;
  if (href) return <a href={href} className="block active:bg-nomad-50">{content}</a>;
  if (onClick) return <button type="button" onClick={onClick} className="block w-full text-left active:bg-nomad-50">{content}</button>;
  return content;
}

const TONES = {
  nomad: 'bg-nomad-50 text-nomad',
  gold: 'bg-amber-50 text-amber-700',
  sky: 'bg-sky-50 text-sky-700',
  rose: 'bg-rose-50 text-rose-700',
  violet: 'bg-violet-50 text-violet-700',
  stone: 'bg-stone-100 text-stone-600',
  red: 'bg-red-50 text-red-600',
  green: 'bg-emerald-50 text-emerald-700',
};

export function IconBadge({ icon: Icon, tone = 'nomad', size = 'md' }) {
  return (
    <div className={cn('rounded-xl flex items-center justify-center shrink-0', TONES[tone] || TONES.nomad, size === 'sm' ? 'w-8 h-8' : 'w-10 h-10')}>
      <Icon className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} strokeWidth={1.9} />
    </div>
  );
}

export function Avatar({ name, size = 40, className }) {
  return (
    <div className={cn('rounded-full bg-nomad-100 text-nomad font-semibold flex items-center justify-center shrink-0', className)} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials(name)}
    </div>
  );
}

export function Pill({ tone = 'stone', children, className }) {
  return <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold', TONES[tone] || TONES.stone, className)}>{children}</span>;
}

export function Stat({ label, value, hint, tone, className, onClick }) {
  const body = (
    <>
      <div className="text-[12px] font-medium text-ink-2">{label}</div>
      <div className={cn('text-[22px] font-bold tracking-tight num mt-1', tone === 'gold' ? 'text-amber-700' : 'text-ink')}>{value}</div>
      {hint ? <div className="text-[11px] text-ink-3 mt-0.5 truncate">{hint}</div> : null}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cn('bg-white rounded-2xl border hairline shadow-card p-4 text-left pressable', className)}>{body}</button>
  ) : (
    <div className={cn('bg-white rounded-2xl border hairline shadow-card p-4', className)}>{body}</div>
  );
}

export function Segmented({ value, onChange, options, className }) {
  return (
    <div className={cn('flex p-1 rounded-xl bg-nomad-100/70', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('flex-1 h-9 rounded-lg text-[14px] font-semibold transition-colors', value === o.value ? 'bg-white text-nomad shadow-card' : 'text-ink-2')}
        >
          {o.label}
          {o.count != null ? <span className="ml-1 text-ink-3 font-medium">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Chips({ value, onChange, options, className }) {
  return (
    <div className={cn('flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn('h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap border transition-colors', value === o.value ? 'bg-nomad text-white border-nomad' : 'bg-white text-ink-2 hairline')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchBar({ value, onChange, placeholder = 'Buscar', autoFocus }) {
  return (
    <div className="relative">
      <Search className="w-4 h-4 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-11 pl-9 pr-9 rounded-xl bg-nomad-100/60 placeholder:text-ink-3 outline-none focus:ring-2 focus:ring-nomad/20"
      />
      {value ? (
        <button onClick={() => onChange('')} className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center rounded-full text-ink-3" aria-label="Limpiar">
          <X className="w-4 h-4" />
        </button>
      ) : null}
    </div>
  );
}

/* ------------------------------ Estados ------------------------------ */

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-6">
      {Icon ? <div className="w-14 h-14 rounded-2xl bg-nomad-50 text-nomad flex items-center justify-center mb-4"><Icon className="w-6 h-6" /></div> : null}
      <p className="font-semibold text-ink">{title}</p>
      {text ? <p className="text-sm text-ink-2 mt-1 max-w-xs">{text}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-xl bg-nomad-100/70', className)} />;
}

export function ListSkeleton({ rows = 5 }) {
  return (
    <div className="bg-white rounded-2xl border hairline divide-y divide-line">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="w-10 h-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'No se pudo cargar la información' }) {
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  return (
    <div className="bg-white rounded-2xl border border-red-100 p-5 flex gap-3">
      <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="font-semibold text-ink">{offline ? 'Sin conexión' : title}</p>
        <p className="text-sm text-ink-2 mt-0.5">{offline ? 'Revisa tu conexión a internet e inténtalo de nuevo.' : friendlyError(error)}</p>
        {onRetry ? (
          <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
            <RefreshCw className="w-4 h-4" /> Reintentar
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function friendlyError(error) {
  const msg = String(error?.message || error || '');
  if (/fetch|network|Failed to fetch|Load failed/i.test(msg)) return 'Hubo un problema de conexión. Tu información no se perdió; inténtalo de nuevo.';
  if (/duplicate|unique/i.test(msg)) return 'Ya existe un registro igual.';
  if (/not null|null value/i.test(msg)) return 'Falta un dato obligatorio.';
  return msg ? `Detalle: ${msg}` : 'Ocurrió un error inesperado.';
}

export function Spinner({ className }) {
  return <Loader2 className={cn('w-5 h-5 animate-spin text-nomad', className)} />;
}

/* ------------------------------ Acciones ------------------------------ */

const BTN = {
  primary: 'bg-nomad text-white active:bg-nomad-800 disabled:bg-nomad-300',
  secondary: 'bg-nomad-100 text-nomad active:bg-nomad-200 disabled:opacity-50',
  outline: 'bg-white text-ink border hairline active:bg-nomad-50 disabled:opacity-50',
  ghost: 'bg-transparent text-nomad active:bg-nomad-50 disabled:opacity-50',
  danger: 'bg-red-50 text-red-600 active:bg-red-100 disabled:opacity-50',
};
const SIZES = { sm: 'h-9 px-3 text-[13px] rounded-lg', md: 'h-11 px-4 text-[15px] rounded-xl', lg: 'h-[52px] px-5 text-[16px] rounded-xl min-h-[52px]' };

export function Button({ variant = 'primary', size = 'md', loading, className, children, block, to, ...props }) {
  if (to) {
    return (
      <Link to={to} className={cn('inline-flex items-center justify-center gap-2 font-semibold transition-colors select-none', BTN[variant], SIZES[size], block && 'w-full', className)}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={cn('inline-flex items-center justify-center gap-2 font-semibold transition-colors select-none', BTN[variant], SIZES[size], block && 'w-full', className)}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, onClick, to, className }) {
  const cls = cn('h-10 w-10 rounded-full flex items-center justify-center text-nomad active:bg-nomad-100', className);
  if (to) return <Link to={to} aria-label={label} className={cls}><Icon className="w-5 h-5" /></Link>;
  return <button type="button" aria-label={label} onClick={onClick} className={cls}><Icon className="w-5 h-5" /></button>;
}

/* ------------------------------ Hoja inferior ------------------------------ */

export function Sheet({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center">
      <div className="absolute inset-0 bg-black/30 animate-fade-in" onClick={onClose} />
      <div className="relative w-full lg:max-w-lg bg-white rounded-t-3xl lg:rounded-3xl shadow-float animate-sheet-up max-h-[88vh] flex flex-col" style={{ paddingBottom: 'max(var(--sab), 12px)' }}>
        <div className="pt-2 pb-1 flex justify-center lg:hidden"><div className="w-10 h-1.5 rounded-full bg-line" /></div>
        {title ? (
          <div className="flex items-center justify-between px-5 pt-2 pb-3">
            <h3 className="text-[17px] font-semibold">{title}</h3>
            <button onClick={onClose} className="h-9 w-9 rounded-full bg-nomad-50 text-ink-2 flex items-center justify-center" aria-label="Cerrar"><X className="w-4 h-4" /></button>
          </div>
        ) : null}
        <div className="overflow-y-auto px-5 pb-3">{children}</div>
        {footer ? <div className="px-5 pt-2 border-t hairline">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------ Campos ------------------------------ */

export function Field({ label, hint, error, required, children, className }) {
  return (
    <label className={cn('block', className)}>
      {label ? (
        <span className="block text-[13px] font-medium text-ink-2 mb-1.5">
          {label}
          {required ? <span className="text-red-500"> *</span> : null}
        </span>
      ) : null}
      {children}
      {error ? <span className="block text-[12px] text-red-600 mt-1">{error}</span> : hint ? <span className="block text-[12px] text-ink-3 mt-1">{hint}</span> : null}
    </label>
  );
}

const inputCls = (error) =>
  cn('w-full h-12 px-3.5 rounded-xl bg-white border outline-none transition-shadow placeholder:text-ink-3',
    error ? 'border-red-300 focus:ring-2 focus:ring-red-200' : 'hairline focus:ring-2 focus:ring-nomad/20 focus:border-nomad-300');

export const TextInput = React.forwardRef(function TextInput({ error, className, ...props }, ref) {
  return <input ref={ref} {...props} className={cn(inputCls(error), className)} />;
});

export function NumberInput({ value, onChange, error, prefix, className, decimals = true, ...props }) {
  return (
    <div className="relative">
      {prefix ? <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3">{prefix}</span> : null}
      <input
        type="text"
        inputMode={decimals ? 'decimal' : 'numeric'}
        enterKeyHint="next"
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value.replace(',', '.').replace(decimals ? /[^\d.]/g : /[^\d]/g, '');
          onChange(raw);
        }}
        {...props}
        className={cn(inputCls(error), 'num', prefix && 'pl-7', className)}
      />
    </div>
  );
}

export function DateInput({ value, onChange, error, ...props }) {
  return <input type="date" value={value || ''} onChange={(e) => onChange(e.target.value || null)} {...props} className={cn(inputCls(error), 'appearance-none')} />;
}

export function TimeInput({ value, onChange, error, ...props }) {
  return <input type="time" value={value || ''} onChange={(e) => onChange(e.target.value || null)} {...props} className={cn(inputCls(error), 'appearance-none')} />;
}

export function DateTimeInput({ value, onChange, error, ...props }) {
  return <input type="datetime-local" value={value || ''} onChange={(e) => onChange(e.target.value || null)} {...props} className={cn(inputCls(error), 'appearance-none')} />;
}

// Select nativo: en iOS abre el selector del sistema (rueda), ideal para una mano.
export function SelectInput({ value, onChange, options, placeholder = 'Seleccionar…', error, ...props }) {
  return (
    <div className="relative">
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} {...props} className={cn(inputCls(error), 'appearance-none pr-9', !value && 'text-ink-3')}>
        <option value="">{placeholder}</option>
        {options.map((o) => {
          const v = typeof o === 'string' ? o : o.value;
          const l = typeof o === 'string' ? o : o.label;
          return <option key={v} value={v}>{l}</option>;
        })}
      </select>
      <ChevronRight className="w-4 h-4 text-ink-3 absolute right-3 top-1/2 -translate-y-1/2 rotate-90 pointer-events-none" />
    </div>
  );
}

export function TextArea({ error, className, ...props }) {
  return <textarea rows={3} {...props} className={cn(inputCls(error), 'h-auto py-3 resize-none', className)} />;
}

export function Toggle({ value, onChange, options }) {
  return <Segmented value={value} onChange={onChange} options={options} />;
}

export function KeyValue({ label, value, mono }) {
  if (value == null || value === '') return null;
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <span className="text-[13px] text-ink-2 shrink-0">{label}</span>
      <span className={cn('text-[14px] text-ink text-right break-words min-w-0', mono && 'font-mono')}>{value}</span>
    </div>
  );
}

export function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative w-[51px] h-[31px] rounded-full transition-colors shrink-0 disabled:opacity-40', checked ? 'bg-nomad' : 'bg-line')}
    >
      <span className={cn('absolute top-[2px] left-[2px] w-[27px] h-[27px] rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
    </button>
  );
}

/** Círculo para palomear un pendiente (área táctil de 44px). */
export function CheckButton({ checked, onToggle, disabled, label = 'Marcar como hecho', busy }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (!disabled && !busy) onToggle(); }}
      disabled={disabled}
      aria-pressed={!!checked}
      aria-label={label}
      className="h-11 w-11 -ml-1 flex items-center justify-center shrink-0 disabled:opacity-40"
    >
      <span className={cn('w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors', checked ? 'bg-nomad border-nomad text-white' : 'border-ink-3/50 bg-white', busy && 'animate-pulse')}>
        {checked ? <Check className="w-4 h-4" strokeWidth={3} /> : null}
      </span>
    </button>
  );
}
