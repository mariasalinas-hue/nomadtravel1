import React from 'react';
import ReactDOM from 'react-dom/client';
import { ClerkProvider } from '@clerk/clerk-react';
import App from '@m/app/App';
import { initNativeShell } from '@m/lib/platform';
import '@m/styles/index.css';

const DATA_MODE = __NOMAD_DATA_MODE__;
const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

function MissingConfig() {
  return (
    <div style={{ fontFamily: 'system-ui', padding: 24 }}>
      <h2>Falta configuración</h2>
      <p>Define VITE_CLERK_PUBLISHABLE_KEY, VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY del ambiente de pruebas, o usa el modo demo (VITE_MOBILE_DATA=mock).</p>
    </div>
  );
}

initNativeShell();

// Solo en el build de prueba "readonly-test": expone el cliente para verificar el candado.
if (__NOMAD_TEST_HOOKS__) {
  import('@/api/supabaseClient').then((m) => { window.__nomadTest = m; });
}

const root = ReactDOM.createRoot(document.getElementById('root'));

if (DATA_MODE !== 'mock' && !PUBLISHABLE_KEY && !__NOMAD_TEST_HOOKS__) {
  root.render(<MissingConfig />);
} else {
  root.render(
    <React.StrictMode>
      {/* En modo demo, ClerkProvider es el doble de prueba (ver mobile/src/dev/clerkMock.jsx) */}
      <ClerkProvider publishableKey={PUBLISHABLE_KEY || 'pk_demo'} afterSignOutUrl="/">
        <App />
      </ClerkProvider>
    </React.StrictMode>
  );
}
