#!/usr/bin/env node
// Verificación automática del MODO SOLO LECTURA — nunca toca producción.
//
// La app se compila con el cliente REAL de Supabase del CRM apuntando a una URL falsa
// (https://fakeproject.supabase.co). Playwright intercepta esa URL y responde con datos
// ficticios, como lo haría PostgREST. Así se comprueba con el código de verdad que:
//   1. Las pantallas cargan y sus consultas tienen la forma correcta (tablas y filtros).
//   2. Ninguna escritura (POST/PATCH/PUT/DELETE, subida de archivos, funciones) sale del teléfono.
//   3. El candado rechaza escrituras aunque se llamen directamente.
//
// Uso:
//   VITE_SUPABASE_URL=https://fakeproject.supabase.co VITE_SUPABASE_ANON_KEY=fake \
//     npx vite build --config mobile/vite.config.js --mode readonly-test
//   npx vite preview --config mobile/vite.config.js --mode readonly-test --port 4192 &
//   node mobile/scripts/readonly-check.mjs
import { createRequire } from 'node:module';
// Playwright viene preinstalado globalmente; createRequire respeta NODE_PATH.
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { buildSeed } from '../src/data/seed.js';

const BASE = process.env.APP_URL || 'http://localhost:4192';
const FAKE = 'fakeproject.supabase.co';
const db = buildSeed();
const reads = new Set();
const writes = [];
const fnCalls = [];

const get = (row, col) => (col.includes('->>') ? row[col.split('->>')[0]]?.[col.split('->>')[1]] : row[col]);
function applyFilters(rows, params) {
  for (const [col, expr] of params) {
    if (['select', 'order', 'limit', 'offset'].includes(col)) continue;
    const [op, ...rest] = expr.split('.');
    const v = rest.join('.');
    const list = v.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''));
    rows = rows.filter((r) => {
      const x = get(r, col);
      if (op === 'eq') return String(x) === v;
      if (op === 'neq') return String(x) !== v;
      if (op === 'in') return list.includes(String(x));
      if (op === 'is') return v === 'null' ? x == null : String(x) === v;
      return true;
    });
  }
  return rows;
}

const routes = [
  '/', '/clientes', '/clientes/cli-0003', '/viajes', '/viajes/proceso/trp-0012', '/viajes?tab=vendidos',
  '/viajes/vendidos/sld-0019', '/agenda', '/mas', '/mas/comisiones', '/mas/estadisticas', '/mas/proveedores',
  '/mas/credenciales', '/mas/tareas', '/mas/ajustes', '/reserva/nueva', '/clientes/nuevo', '/viajes/proceso/nuevo',
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 14'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await ctx.route(`https://${FAKE}/**`, async (route) => {
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();
  if (url.pathname.startsWith('/functions/v1/')) {
    fnCalls.push(url.pathname);
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"answer":"ok"}' });
  }
  if (method !== 'GET' && method !== 'HEAD') {
    writes.push(`${method} ${url.pathname}`);
    return route.fulfill({ status: 403, body: '{}' });
  }
  const table = url.pathname.replace('/rest/v1/', '');
  reads.add(`${table}?${[...url.searchParams.keys()].filter((k) => k !== 'select').join(',')}`);
  const rows = applyFilters(db[table] || [], url.searchParams);
  const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? rows[0] || null : rows) });
});

const missing = [];
for (const r of routes) {
  await page.goto(BASE + r, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const text = await page.locator('body').innerText();
  if (/Algo salió mal/.test(text)) missing.push(`${r}: pantalla de error`);
  const forms = ['/reserva/nueva', '/clientes/nuevo', '/viajes/proceso/nuevo'];
  if (forms.includes(r) && !/modo solo lectura/i.test(text)) missing.push(`${r}: no mostró el aviso de solo lectura`);
  if (!forms.includes(r) && /Nueva reserva|Agregar reservación|Crear cliente|Pagado a agencia|El proveedor ya pagó/.test(text)) missing.push(`${r}: muestra una acción de escritura`);
}

// Candado directo: intentar escribir aunque la interfaz no lo permita
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__nomadTest);
const direct = await page.evaluate(async () => {
  const { supabaseAPI, supabase } = window.__nomadTest;
  const res = {};
  const tryIt = async (name, fn) => {
    try { await fn(); res[name] = 'PERMITIDA'; } catch (e) { res[name] = /solo lectura/i.test(e.message) ? 'bloqueada' : `error: ${e.message}`; }
  };
  await tryIt('Client.create', () => supabaseAPI.entities.Client.create({ first_name: 'X' }));
  await tryIt('TripService.update', () => supabaseAPI.entities.TripService.update('x', { price: 1 }));
  await tryIt('SoldTrip.delete', () => supabaseAPI.entities.SoldTrip.delete('x'));
  await tryIt('User.create (auto-alta)', () => supabaseAPI.entities.User.create({ email: 'x' }));
  await tryIt('storage.uploadFile', () => supabaseAPI.storage.uploadFile(new Blob(['x'])));
  await tryIt('from().insert', () => supabase.from('clients').insert({ a: 1 }));
  await tryIt('from().update', () => supabase.from('clients').update({ a: 1 }).eq('id', 'x'));
  await tryIt('rpc', () => supabase.rpc('x'));
  const fn = await supabase.functions.invoke('push-register', { body: {} });
  res['functions.invoke(push-register)'] = fn.error && /solo lectura/i.test(fn.error.message) ? 'bloqueada' : 'PERMITIDA';
  return res;
});

await browser.close();

console.log('\n=== Lecturas hechas (tabla?filtros) ===');
[...reads].sort().forEach((r) => console.log(' ·', r));
console.log('\n=== Candado directo ===');
Object.entries(direct).forEach(([k, v]) => console.log(` ${v === 'bloqueada' ? '✓' : '✖'} ${k}: ${v}`));
console.log('\n=== Escrituras que llegaron a la red ===', writes.length ? writes : 'ninguna ✓');
console.log('=== Funciones llamadas ===', fnCalls.length ? fnCalls : 'ninguna ✓');
console.log('=== Problemas de interfaz ===', missing.length ? missing : 'ninguno ✓');
console.log('=== Errores JS ===', errors.length ? errors : 'ninguno ✓');
const ok = !writes.length && !missing.length && !errors.length && Object.values(direct).every((v) => v === 'bloqueada');
console.log(ok ? '\nRESULTADO: ✓ solo lectura verificado' : '\nRESULTADO: ✖ revisar');
process.exit(ok ? 0 : 1);
