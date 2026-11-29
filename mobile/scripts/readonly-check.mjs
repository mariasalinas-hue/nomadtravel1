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
//   node mobile/scripts/readonly-check.mjs            (fase none: todo bloqueado)
//   NOMAD_TEST_LEVEL=2a … build + node … --level 2a   (fase 2a: solo escrituras permitidas, con sus campos)
import { createRequire } from 'node:module';
// Playwright viene preinstalado globalmente; createRequire respeta NODE_PATH.
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { buildSeed } from '../src/data/seed.js';

const BASE = process.env.APP_URL || 'http://localhost:4192';
const LEVEL = process.argv.includes('--level') ? process.argv[process.argv.indexOf('--level') + 1] : 'none';
// Tablas y campos que la fase 2a puede escribir (debe coincidir con WRITE_RULES de guardedSupabase.js)
const ALLOWED_2A = { trip_reminders: ['completed'], trip_services: ['paid_to_agency', 'paid_to_agency_date'], tasks: null, users: null };
const ALLOWED_2B = { ...ALLOWED_2A, clients: null, trips: null, sold_trips: 'POST' };
const ALLOWED_BY_LEVEL = { none: {}, '2a': ALLOWED_2A, '2b': ALLOWED_2B };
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
    const table = url.pathname.replace('/rest/v1/', '');
    let body = {};
    try { body = JSON.parse(req.postData() || '{}'); } catch { /* noop */ }
    const row = Array.isArray(body) ? body[0] || {} : body;
    writes.push({ method, table, keys: Object.keys(row) });
    // Respuesta tipo PostgREST para que la app continúe (sin base real detrás)
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(req.headers()['accept']?.includes('object') ? { id: 'nuevo', ...row } : [{ id: 'nuevo', ...row }]) });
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
  const forms = LEVEL === '2b' ? ['/reserva/nueva'] : ['/reserva/nueva', '/clientes/nuevo', '/viajes/proceso/nuevo'];
  if (forms.includes(r) && !/siguiente fase/i.test(text)) missing.push(`${r}: no mostró el aviso de función no habilitada`);
  const forbidden = LEVEL === 'none' ? /Nueva reserva|Agregar reservación|Crear cliente|El proveedor ya pagó/ : /Nueva reserva|Agregar reservación/;
  if (!forms.includes(r) && forbidden.test(text)) missing.push(`${r}: muestra una acción no permitida en la fase ${LEVEL}`);
}

// Clics reales (fase 2a): marcar un recordatorio y reportar una comisión por cobrar
const clicks = {};
if (LEVEL === '2a' || LEVEL === '2b') {
  const before = writes.length;
  await page.goto(BASE + '/viajes/vendidos/sld-0019', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Recordatorios' }).click();
  await page.getByText('Enviar itinerario final al cliente').click();
  await page.waitForTimeout(800);
  clicks.recordatorio = writes.slice(before).map((w) => `${w.method} ${w.table} {${w.keys.join(',')}}`);
  const before2 = writes.length;
  await page.goto(BASE + '/mas/comisiones', { waitUntil: 'networkidle' });
  // Palomita rápida de la fila (reporta "el proveedor pagó a la agencia")
  await page.locator('div.flex.items-center.pl-3', { hasText: 'One&Only Palmilla' }).getByRole('button', { name: 'El proveedor ya pagó a la agencia' }).click();
  await page.waitForTimeout(800);
  clicks.comision = writes.slice(before2).map((w) => `${w.method} ${w.table} {${w.keys.join(',')}}`);
}

if (LEVEL === '2b') {
  // Crear cliente con el formulario
  let before = writes.length;
  await page.goto(BASE + '/clientes/nuevo', { waitUntil: 'networkidle' });
  const inputs = page.locator('main input');
  await inputs.nth(0).fill('Prueba');
  await inputs.nth(1).fill('Automatizada');
  await inputs.nth(2).fill('prueba.automatizada@ejemplo.test');
  await page.getByRole('button', { name: 'Crear cliente' }).click();
  await page.waitForTimeout(900);
  clicks.cliente = writes.slice(before).map((w) => `${w.method} ${w.table} {${w.keys.sort().join(',')}}`);
  // Vender una cotización aceptada (Fernanda, con fechas)
  before = writes.length;
  await page.goto(BASE + '/viajes/proceso/trp-0015', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Se vendió/ }).click();
  await page.waitForTimeout(1200);
  clicks.vender = writes.slice(before).map((w) => `${w.method} ${w.table} {${w.keys.sort().join(',')}}`);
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
  await tryIt('TripService.update {price}', () => supabaseAPI.entities.TripService.update('x', { price: 1 }));
  await tryIt('TripService.update {paid_to_agency + price}', () => supabaseAPI.entities.TripService.update('x', { paid_to_agency: true, price: 1 }));
  await tryIt('SoldTrip.update', () => supabaseAPI.entities.SoldTrip.update('x', { total_price: 1 }));
  await tryIt('TripService.create', () => supabaseAPI.entities.TripService.create({ sold_trip_id: 'x', price: 1 }));
  await tryIt('Client.delete', () => supabaseAPI.entities.Client.delete('x'));
  await tryIt('ClientPayment.create', () => supabaseAPI.entities.ClientPayment.create({ amount: 1 }));
  await tryIt('SoldTrip.delete', () => supabaseAPI.entities.SoldTrip.delete('x'));
  await tryIt('TripReminder.update {task}', () => supabaseAPI.entities.TripReminder.update('x', { task: 'cambiar texto' }));
  await tryIt('storage.uploadFile', () => supabaseAPI.storage.uploadFile(new Blob(['x'])));
  await tryIt('from().insert', () => supabase.from('clients').insert({ a: 1 }));
  await tryIt('from().update', () => supabase.from('clients').update({ a: 1 }).eq('id', 'x'));
  await tryIt('rpc', () => supabase.rpc('x'));
  res.__allowed = {};
  const tryAllowed = async (name, fn) => { try { await fn(); res.__allowed[name] = 'pasó'; } catch (e) { res.__allowed[name] = /solo lectura/i.test(e.message) ? 'bloqueada' : `error: ${e.message}`; } };
  await tryAllowed('TripReminder.update {completed}', () => supabaseAPI.entities.TripReminder.update('rem-x', { completed: true }));
  await tryAllowed('TripService.update {paid_to_agency, paid_to_agency_date}', () => supabaseAPI.entities.TripService.update('svc-x', { paid_to_agency: true, paid_to_agency_date: '2026-11-29' }));
  await tryAllowed('Task.create', () => supabaseAPI.entities.Task.create({ title: 'x', created_by: 'x' }));
  await tryAllowed('Task.update {completed}', () => supabaseAPI.entities.Task.update('t', { completed: true }));
  await tryAllowed('User.create (auto-alta)', () => supabaseAPI.entities.User.create({ email: 'x' }));
  res.__allowed2b = {};
  const try2b = async (name, fn) => { try { await fn(); res.__allowed2b[name] = 'pasó'; } catch (e) { res.__allowed2b[name] = /solo lectura/i.test(e.message) ? 'bloqueada' : `error: ${e.message}`; } };
  await try2b('Client.create', () => supabaseAPI.entities.Client.create({ first_name: 'X' }));
  await try2b('Client.update', () => supabaseAPI.entities.Client.update('x', { notes: 'x' }));
  await try2b('Trip.create', () => supabaseAPI.entities.Trip.create({ destination: 'X' }));
  await try2b('Trip.update', () => supabaseAPI.entities.Trip.update('x', { stage: 'cotizando' }));
  await try2b('SoldTrip.create', () => supabaseAPI.entities.SoldTrip.create({ client_name: 'X' }));
  const fn = await supabase.functions.invoke('push-register', { body: {} });
  res['functions.invoke(push-register)'] = fn.error && /solo lectura/i.test(fn.error.message) ? 'bloqueada' : 'PERMITIDA';
  return res;
});

await browser.close();

console.log('\n=== Lecturas hechas (tabla?filtros) ===');
[...reads].sort().forEach((r) => console.log(' ·', r));
const allowed = direct.__allowed; delete direct.__allowed;
const allowed2b = direct.__allowed2b; delete direct.__allowed2b;
console.log(`\n=== Fase de escritura: ${LEVEL} ===`);
console.log('\n=== Escrituras NO permitidas (deben estar bloqueadas) ===');
Object.entries(direct).forEach(([k, v]) => console.log(` ${v === 'bloqueada' ? '✓' : '✖'} ${k}: ${v}`));
console.log('\n=== Escrituras de la fase 2a ===');
const expectAllowed = LEVEL === '2a' || LEVEL === '2b';
const expect2b = LEVEL === '2b';
Object.entries(allowed).forEach(([k, v]) => console.log(` ${(expectAllowed ? v === 'pasó' : v === 'bloqueada') ? '✓' : '✖'} ${k}: ${v}`));
console.log('\n=== Escrituras de la fase 2b ===');
Object.entries(allowed2b).forEach(([k, v]) => console.log(` ${(expect2b ? v === 'pasó' : v === 'bloqueada') ? '✓' : '✖'} ${k}: ${v}`));
if (LEVEL !== 'none') console.log('\n=== Clics reales ===', JSON.stringify(clicks, null, 1));
const rulesNet = ALLOWED_BY_LEVEL[LEVEL] || {};
const badWrites = writes.filter((w) => {
  if (!(w.table in rulesNet)) return true;
  const f = rulesNet[w.table];
  if (f === 'POST') return w.method !== 'POST';
  return f && !w.keys.every((k) => f.includes(k));
});
console.log('\n=== Escrituras fuera de lo permitido que llegaron a la red ===', badWrites.length ? badWrites : 'ninguna ✓');
console.log('=== Funciones llamadas ===', fnCalls.length ? fnCalls : 'ninguna ✓');
console.log('=== Problemas de interfaz ===', missing.length ? missing : 'ninguno ✓');
console.log('=== Errores JS ===', errors.length ? errors : 'ninguno ✓');
const clicksOk =
  LEVEL === 'none' ||
  (clicks.recordatorio?.join() === 'PATCH trip_reminders {completed}' &&
    clicks.comision?.join() === 'PATCH trip_services {paid_to_agency,paid_to_agency_date}' &&
    (LEVEL !== '2b' ||
      (/^POST clients \{.*created_by.*email.*first_name.*last_name/.test(clicks.cliente?.[0] || '') && clicks.cliente.length === 1 &&
        clicks.vender?.length === 2 && clicks.vender[0].startsWith('POST sold_trips') && clicks.vender[1] === 'PATCH trips {stage}')));
const ok = !badWrites.length && !missing.length && !errors.length && clicksOk
  && Object.values(direct).every((v) => v === 'bloqueada')
  && Object.values(allowed).every((v) => (expectAllowed ? v === 'pasó' : v === 'bloqueada'))
  && Object.values(allowed2b).every((v) => (expect2b ? v === 'pasó' : v === 'bloqueada'));
console.log(ok ? `\nRESULTADO: ✓ candado verificado (fase ${LEVEL})` : '\nRESULTADO: ✖ revisar');
process.exit(ok ? 0 : 1);
