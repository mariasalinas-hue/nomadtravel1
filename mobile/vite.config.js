// Nomad App (móvil) — configuración de Vite INDEPENDIENTE del CRM de escritorio.
//
// - El CRM de escritorio sigue usando /vite.config.js + /index.html -> /dist (Vercel).
// - La app móvil usa este archivo + /mobile/index.html -> /mobile/dist (Capacitor).
// - Reutiliza el código del CRM vía el alias "@/..." (apunta a /src).
//
// Modos de datos (VITE_MOBILE_DATA):
//   "mock"     -> datos ficticios en memoria/localStorage. NO toca Supabase ni Clerk.
//   "supabase" -> Supabase + Clerk reales (usa las variables del .env del ambiente).
//
// En modo mock se redirigen (alias) algunos módulos compartidos a "dobles" de prueba,
// para que la lógica reutilizada del CRM (recalculos, hooks) funcione sin backend.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const m = (p) => path.resolve(here, 'src', p);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, 'VITE_');
  // mode "artifact": vista previa privada como página de Claude (datos demo, rutas relativas, navegación en memoria)
  const isArtifact = mode === 'artifact';
  // mode "readonly-test": prueba automática del candado de solo lectura (cliente de Supabase REAL
  // apuntando a una URL falsa interceptada por Playwright + sesión de prueba). Nunca toca producción.
  const isReadonlyTest = mode === 'readonly-test';
  const dataMode = isArtifact ? 'mock' : isReadonlyTest ? 'supabase' : env.VITE_MOBILE_DATA || (mode === 'production' ? 'supabase' : 'mock');
  const isMock = dataMode === 'mock';
  // Con datos reales, la escritura se habilita POR FASES (ver mobile/src/lib/mode.jsx):
  // VITE_MOBILE_WRITE_LEVEL = none (default) | 2a | 2b | 2c | full. Demo = full (datos ficticios).
  const LEVELS = ['none', '2a', '2b', '2c', 'full'];
  const requested = env.VITE_MOBILE_WRITE_LEVEL || (env.VITE_MOBILE_READONLY === 'false' ? 'full' : 'none');
  const writeLevel = isMock ? 'full' : isReadonlyTest ? (process.env.NOMAD_TEST_LEVEL || 'none') : LEVELS.includes(requested) ? requested : 'none';
  const guarded = !isMock && writeLevel !== 'full';

  // Orden importa: los alias exactos van antes que el genérico "@".
  const alias = [
    // Sin herramientas de suplantación en móvil: SpoofContext siempre devuelve el usuario real.
    { find: /^@\/contexts\/SpoofContext(\.jsx)?$/, replacement: m('dev/noSpoof.jsx') },
    // Algunas páginas del CRM leen ViewModeContext de Layout; en móvil siempre es vista de agente.
    { find: /^@\/Layout(\.jsx)?$/, replacement: m('dev/layoutShim.jsx') },
    ...(guarded ? [{ find: /^@\/api\/supabaseClient(\.js)?$/, replacement: m('data/guardedSupabase.js') }] : []),
    ...(isReadonlyTest ? [{ find: /^@clerk\/clerk-react$/, replacement: m('dev/clerkMock.jsx') }] : []),
    ...(isMock
      ? [
          { find: /^@\/api\/supabaseClient(\.js)?$/, replacement: m('data/mockSupabase.js') },
          { find: /^@clerk\/clerk-react$/, replacement: m('dev/clerkMock.jsx') },
        ]
      : []),
    // Base44 no se usa en móvil; si algún módulo compartido lo importa, recibe un stub inofensivo.
    { find: /^@\/api\/base44Client(\.js)?$/, replacement: m('dev/base44Stub.js') },
    { find: '@m', replacement: path.resolve(here, 'src') },
    { find: '@', replacement: path.resolve(repoRoot, 'src') },
  ];

  return {
    root: here,
    envDir: repoRoot,
    base: isArtifact ? './' : '/', // Capacitor sirve la app desde la raíz (capacitor://localhost/)
    publicDir: path.resolve(here, 'public'),
    plugins: [react()],
    resolve: { alias },
    define: {
      __NOMAD_DATA_MODE__: JSON.stringify(dataMode),
      __NOMAD_WRITE_LEVEL__: JSON.stringify(writeLevel),
      __NOMAD_TEST_HOOKS__: JSON.stringify(isReadonlyTest),
      __NOMAD_ROUTER__: JSON.stringify(isArtifact ? 'memory' : 'browser'),
      __NOMAD_APP_VERSION__: JSON.stringify(process.env.npm_package_version || '0.1.0'),
    },
    css: {
      postcss: {
        plugins: [tailwind({ config: path.resolve(here, 'tailwind.config.cjs') }), autoprefixer()],
      },
    },
    server: { port: 5174, host: true },
    preview: { port: 4174, host: true },
    build: {
      outDir: path.resolve(here, isArtifact ? 'dist-artifact' : isReadonlyTest ? 'dist-readonly-test' : 'dist'),
      emptyOutDir: true,
      chunkSizeWarningLimit: 1200,
    },
  };
});
