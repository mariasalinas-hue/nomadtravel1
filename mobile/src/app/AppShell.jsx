// Estructura de navegación de Nomad App.
//  - iPhone (< 768px): barra inferior con 5 secciones + botón flotante "Nueva reserva".
//  - iPad (≥ 768px): barra lateral; el contenido ocupa el resto (vista dividida en ≥ 1024px).
import { can, LIMITED, LIMITED_LABEL, FEATURES } from '@m/lib/mode';
import React from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import { Home, Users, Plane, CalendarDays, LayoutGrid, Plus, Sparkles, WifiOff, Wallet, BarChart3, Building2, KeyRound, ListChecks, Settings, CalendarHeart, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { NomadMark, NomadWordmark } from '@m/components/Brand';
import { useOnline } from '@m/lib/useOnline';
import { useAgent } from '@m/data/queries';
import { Avatar } from '@m/components/ui';

export const TABS = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/viajes', label: 'Viajes', icon: Plane },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/mas', label: 'Más', icon: LayoutGrid },
];

export const MORE_ITEMS = [
  { to: '/mas/comisiones', label: 'Mis comisiones', icon: Wallet },
  { to: '/mas/tareas', label: 'Tareas y recordatorios', icon: ListChecks },
  ...(FEATURES.teamEvents ? [{ to: '/mas/eventos', label: 'Eventos del equipo', icon: CalendarHeart }] : []),
  { to: '/mas/estadisticas', label: 'Estadísticas', icon: BarChart3 },
  { to: '/mas/proveedores', label: 'Proveedores', icon: Building2 },
  { to: '/mas/credenciales', label: 'Credenciales', icon: KeyRound },
  { to: '/mas/ajustes', label: 'Configuración', icon: Settings },
];

// Pantallas raíz donde se muestra el botón flotante de nueva reserva (iPhone)
const FAB_ROUTES = can('reservations') ? ['/', '/viajes', '/agenda', '/clientes'] : [];

export default function AppShell() {
  const location = useLocation();
  const online = useOnline();
  const showFab = FAB_ROUTES.includes(location.pathname);
  // Flujos de captura a pantalla completa (sin barra inferior que tape el botón de guardar)
  const isTaskFlow = /\/(nueva|nuevo|editar)$/.test(location.pathname);

  return (
    <div className="min-h-[100dvh] md:flex">
      <Sidebar />
      <div className="flex-1 min-w-0 relative">
        {!online && (
          <div className="sticky top-0 z-30 bg-amber-50 text-amber-800 text-[13px] font-medium flex items-center justify-center gap-2 py-1.5" style={{ paddingTop: 'calc(var(--sat) + 6px)' }}>
            <WifiOff className="w-4 h-4" /> Sin conexión — tus capturas se guardan como borrador
          </div>
        )}
        {LIMITED && (
          <div className="md:hidden sticky top-0 z-30 bg-amber-50 text-amber-800 text-[12px] font-semibold flex items-center justify-center gap-1.5 pb-1" style={{ paddingTop: 'calc(var(--sat) + 4px)' }}>
            <Lock className="w-3.5 h-3.5" /> {LIMITED_LABEL}
          </div>
        )}
        <Outlet />
      </div>

      {showFab && (
        <Link
          to="/reserva/nueva"
          className="md:hidden hide-on-kb fixed right-4 z-30 h-14 pl-4 pr-5 rounded-full bg-nomad text-white shadow-float flex items-center gap-2 font-semibold pressable"
          style={{ bottom: 'calc(var(--tabbar-h) + var(--sab) + 14px)' }}
        >
          <Plus className="w-5 h-5" strokeWidth={2.5} /> Nueva reserva
        </Link>
      )}
      {!isTaskFlow && <TabBar />}
    </div>
  );
}

function TabBar() {
  return (
    <nav
      className="md:hidden hide-on-kb fixed bottom-0 inset-x-0 z-30 bg-white/90 backdrop-blur-xl border-t hairline"
      style={{ paddingBottom: 'var(--sab)' }}
      aria-label="Navegación principal"
    >
      <div className="grid grid-cols-5" style={{ height: 'var(--tabbar-h)' }}>
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) => cn('flex flex-col items-center justify-center gap-1 text-[11px] font-semibold', isActive ? 'text-nomad' : 'text-ink-3')}
          >
            {({ isActive }) => (
              <>
                <t.icon className="w-6 h-6" strokeWidth={isActive ? 2.3 : 1.8} />
                {t.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function Sidebar() {
  const { agent } = useAgent();
  const item = ({ isActive }) =>
    cn('flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] font-medium transition-colors', isActive ? 'bg-nomad-100 text-nomad' : 'text-ink-2 hover:bg-nomad-50');
  return (
    <aside className="hidden md:flex w-[240px] lg:w-[260px] shrink-0 flex-col border-r hairline bg-white sticky top-0 h-[100dvh]" style={{ paddingTop: 'var(--sat)' }}>
      <div className="flex items-center gap-2.5 px-5 h-16">
        <NomadMark size={34} />
        <NomadWordmark />
      </div>
      <div className="px-3">
        {!can('reservations') ? (
          <div className="flex items-center justify-center gap-2 h-10 rounded-xl bg-amber-50 text-amber-800 text-[13px] font-semibold"><Lock className="w-4 h-4" /> {LIMITED_LABEL.split(' · ')[0]}</div>
        ) : (
          <Link to="/reserva/nueva" className="flex items-center justify-center gap-2 h-12 rounded-xl bg-nomad text-white font-semibold pressable">
            <Plus className="w-5 h-5" strokeWidth={2.5} /> Nueva reserva
          </Link>
        )}
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {TABS.filter((t) => t.to !== '/mas').map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={item}>
            <t.icon className="w-5 h-5" /> {t.label}
          </NavLink>
        ))}
        <div className="pt-4 pb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-3">Más</div>
        {MORE_ITEMS.map((t) => (
          <NavLink key={t.to} to={t.to} className={item}>
            <t.icon className="w-5 h-5" /> {t.label}
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t hairline space-y-1" style={{ paddingBottom: 'max(var(--sab), 12px)' }}>
        <NavLink to="/ask" className={item}>
          <Sparkles className="w-5 h-5 text-gold" /> Pregúntale a tu CRM
        </NavLink>
        <NavLink to="/mas/ajustes" className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-nomad-50">
          <Avatar name={agent?.full_name} size={32} />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold truncate">{agent?.full_name}</div>
            <div className="text-[11px] text-ink-3 truncate">{agent?.email}</div>
          </div>
        </NavLink>
      </div>
    </aside>
  );
}
