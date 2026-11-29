import React, { Suspense, lazy } from 'react';
import { BrowserRouter, MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useUser } from '@clerk/clerk-react';
import { Toaster } from 'sonner';
import { useEnsureAgentProfile } from '@/hooks/useEnsureAgentProfile';
import { PushProvider } from '@m/lib/push';
import { can, FEATURES, WriteGate } from '@m/lib/mode';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import AppShell from '@m/app/AppShell';
import LoginScreen from '@m/screens/LoginScreen';
import HomeScreen from '@m/screens/HomeScreen';
import { Spinner } from '@m/components/ui';

// Pantallas secundarias en chunks separados: el arranque solo carga Inicio.
const ClientsScreen = lazy(() => import('@m/screens/clients/ClientsScreen'));
const ClientDetailScreen = lazy(() => import('@m/screens/clients/ClientDetailScreen'));
const ClientFormScreen = lazy(() => import('@m/screens/clients/ClientFormScreen'));
const TripsScreen = lazy(() => import('@m/screens/trips/TripsScreen'));
const TripDetailScreen = lazy(() => import('@m/screens/trips/TripDetailScreen'));
const TripFormScreen = lazy(() => import('@m/screens/trips/TripFormScreen'));
const SoldTripDetailScreen = lazy(() => import('@m/screens/trips/SoldTripDetailScreen'));
const NewReservationScreen = lazy(() => import('@m/features/reservations/NewReservationScreen'));
const AgendaScreen = lazy(() => import('@m/screens/AgendaScreen'));
const MoreScreen = lazy(() => import('@m/screens/more/MoreScreen'));
const CommissionsScreen = lazy(() => import('@m/screens/more/CommissionsScreen'));
const StatsScreen = lazy(() => import('@m/screens/more/StatsScreen'));
const SuppliersScreen = lazy(() => import('@m/screens/more/SuppliersScreen'));
const SupplierDetailScreen = lazy(() => import('@m/screens/more/SupplierDetailScreen'));
const CredentialsScreen = lazy(() => import('@m/screens/more/CredentialsScreen'));
const TasksScreen = lazy(() => import('@m/screens/more/TasksScreen'));
const EventsScreen = lazy(() => import('@m/screens/more/EventsScreen'));
const SettingsScreen = lazy(() => import('@m/screens/more/SettingsScreen'));
const AskScreen = lazy(() => import('@m/screens/AskScreen'));

// En la vista previa como página privada no hay URL propia: la navegación vive en memoria.
const Router = __NOMAD_ROUTER__ === 'memory' ? MemoryRouter : BrowserRouter;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: true, retry: 1, staleTime: 30_000 },
    mutations: { retry: 0 }, // nunca reintentar escrituras a ciegas: evita duplicados
  },
});

function Loading() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Spinner className="w-7 h-7" />
    </div>
  );
}

// Misma auto-alta de agente que el CRM (crea su ficha en "users" si no existe).
// En solo lectura NO se ejecuta: es una escritura.
function EnsureAgentProfile() {
  useEnsureAgentProfile();
  return null;
}

function AuthedApp() {
  return (
    <PushProvider>
    {can('profile') && <EnsureAgentProfile />}
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomeScreen />} />

          <Route path="clientes" element={<ClientsScreen />}>
            <Route path=":id" element={<ClientDetailScreen />} />
          </Route>
          <Route path="clientes/nuevo" element={<WriteGate cap="clients"><ClientFormScreen /></WriteGate>} />
          <Route path="clientes/:id/editar" element={<WriteGate cap="clients"><ClientFormScreen /></WriteGate>} />

          <Route path="viajes" element={<TripsScreen />}>
            <Route path="proceso/:id" element={<TripDetailScreen />} />
            <Route path="vendidos/:id" element={<SoldTripDetailScreen />} />
          </Route>
          <Route path="viajes/proceso/nuevo" element={<WriteGate cap="trips"><TripFormScreen /></WriteGate>} />
          <Route path="viajes/proceso/:id/editar" element={<WriteGate cap="trips"><TripFormScreen /></WriteGate>} />

          <Route path="reserva/nueva" element={<WriteGate cap="reservations"><NewReservationScreen /></WriteGate>} />
          <Route path="agenda" element={<AgendaScreen />} />
          <Route path="ask" element={<AskScreen />} />

          <Route path="mas" element={<MoreScreen />} />
          <Route path="mas/comisiones" element={<CommissionsScreen />} />
          <Route path="mas/estadisticas" element={<StatsScreen />} />
          <Route path="mas/proveedores" element={<SuppliersScreen />}>
            <Route path=":id" element={<SupplierDetailScreen />} />
          </Route>
          <Route path="mas/credenciales" element={<CredentialsScreen />} />
          <Route path="mas/tareas" element={<TasksScreen />} />
          {FEATURES.teamEvents && <Route path="mas/eventos" element={<EventsScreen />} />}
          <Route path="mas/ajustes" element={<SettingsScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
    </PushProvider>
  );
}

function Gate() {
  const { isLoaded, isSignedIn } = useUser();
  if (!isLoaded) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-canvas">
        <Spinner className="w-7 h-7" />
      </div>
    );
  }
  return isSignedIn ? <AuthedApp /> : <LoginScreen />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <ErrorBoundary>
          <Gate />
        </ErrorBoundary>
      </Router>
      <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'Montserrat Variable, sans-serif' } }} />
    </QueryClientProvider>
  );
}
