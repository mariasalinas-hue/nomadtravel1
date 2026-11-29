#!/usr/bin/env node
// Verificación automática del CANDADO DE ESCRITURA por fases — nunca toca producción.
//
// La app se compila con el cliente REAL de Supabase del CRM apuntando a una URL falsa
// (https://fakeproject.supabase.co). Playwright intercepta esa URL y responde con datos
// ficticios, como lo haría PostgREST. Así se comprueba con el código de verdad que:
//   1. Las pantallas cargan y sus consultas tienen la forma correcta.
//   2. Solo las escrituras permitidas en la fase salen a la red, y solo con sus campos.
//   3. El candado rechaza todo lo demás aunque se llame directamente.
//   4. Los flujos reales (clics) envían exactamente lo mismo que el CRM.
//
// Uso:  npm run mobile:check-readonly   (compila y prueba las fases none, 2a, 2b y 2c)
//   o:  NOMAD_TEST_LEVEL=2c VITE_SUPABASE_URL=https://fakeproject.supabase.co VITE_SUPABASE_ANON_KEY=fake \
//         npx vite build --config mobile/vite.config.js --mode readonly-test
//       npx vite preview --config mobile/vite.config.js --mode readonly-test --port 4192 &
//       node mobile/scripts/readonly-check.mjs --level 2c
import { createRequire } from 'node:module';
import { buildSeed } from '../src/data/seed.js';

// Playwright viene preinstalado globalmente; createRequire respeta NODE_PATH.
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const BASE = process.env.APP_URL || 'http://localhost:4192';
const LEVEL = process.argv.includes('--level') ? process.argv[process.argv.indexOf('--level') + 1] : 'none';
const RANK = { none: 0, '2a': 1, '2b': 2, '2c': 3 };
const R = RANK[LEVEL] ?? 0;
const FAKE = 'fakeproject.supabase.co';

// Lo que puede llegar a la red en cada fase (debe coincidir con WRITE_RULES de guardedSupabase.js).
// { post, patch }: null = cualquier campo · array = solo esos campos · ausente = no permitido
const SERVICE_FIELDS = ['service_type', 'service_name', 'sold_trip_id', 'price', 'commission', 'payment_type', 'notes',
  'payment_date', 'start_date', 'end_date', 'metadata', 'reservation_status', 'paid_to_agency', 'paid_to_agency_date', 'created_by'];
const NET = {
  none: {},
  '2a': { trip_reminders: { patch: ['completed'] }, trip_services: { patch: ['paid_to_agency', 'paid_to_agency_date'] }, tasks: { post: null, patch: ['completed'] }, users: { post: null } },
};
NET['2b'] = { ...NET['2a'], clients: { post: null, patch: null }, trips: { post: null, patch: null }, sold_trips: { post: null } };
NET['2c'] = { ...NET['2b'], trip_services: { post: SERVICE_FIELDS, patch: SERVICE_FIELDS }, sold_trips: { post: null, patch: ['total_price', 'total_commission'] } };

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
  const table = url.pathname.replace('/rest/v1/', '');
  if (method !== 'GET' && method !== 'HEAD') {
    let body = {};
    try { body = JSON.parse(req.postData() || '{}'); } catch { /* noop */ }
    const row = Array.isArray(body) ? body[0] || {} : body;
    writes.push({ method, table, keys: Object.keys(row).sort(), body: row });
    const out = { id: `nuevo-${writes.length}`, ...row };
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(req.headers()['accept']?.includes('object') ? out : [out]) });
  }
  reads.add(`${table}?${[...url.searchParams.keys()].filter((k) => k !== 'select').join(',')}`);
  const rows = applyFilters(db[table] || [], url.searchParams);
  const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? rows[0] || null : rows) });
});

/* ---------- 1) Recorrido de pantallas ---------- */
const routes = [
  '/', '/clientes', '/clientes/cli-0003', '/viajes', '/viajes/proceso/trp-0012', '/viajes?tab=vendidos',
  '/viajes/vendidos/sld-0019', '/agenda', '/mas', '/mas/comisiones', '/mas/estadisticas', '/mas/proveedores',
  '/mas/credenciales', '/mas/tareas', '/mas/ajustes', '/reserva/nueva', '/clientes/nuevo', '/viajes/proceso/nuevo',
];
const gated = { '/clientes/nuevo': 2, '/viajes/proceso/nuevo': 2, '/reserva/nueva': 3 }; // fase mínima de cada formulario
const uiProblems = [];
for (const r of routes) {
  await page.goto(BASE + r, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const text = await page.locator('body').innerText();
  if (/Algo salió mal/.test(text)) uiProblems.push(`${r}: pantalla de error`);
  if (r in gated) {
    const shouldGate = R < gated[r];
    if (shouldGate !== /siguiente fase/i.test(text)) uiProblems.push(`${r}: ${shouldGate ? 'debió mostrar el aviso' : 'no debió bloquearse'}`);
  } else {
    if (R < 3 && /Nueva reserva|Agregar reservación/.test(text)) uiProblems.push(`${r}: muestra captura de reservas antes de la fase 2c`);
    if (R < 1 && /El proveedor ya pagó/.test(text)) uiProblems.push(`${r}: muestra reporte de comisión en solo lectura`);
  }
}

/* ---------- 2) Clics reales ---------- */
const clicks = {};
// Si un flujo falla, guarda captura (CHECK_SHOTS=carpeta) y sigue con el reporte
async function step(name, fn) {
  try { await fn(); } catch (e) {
    uiProblems.push(`flujo "${name}" falló: ${e.message.split('\n')[0]}`);
    if (process.env.CHECK_SHOTS) await page.screenshot({ path: `${process.env.CHECK_SHOTS}/fallo-${name}.png` }).catch(() => {});
  }
}
const since = (n) => writes.slice(n).map((w) => `${w.method} ${w.table} {${w.keys.join(',')}}`);

if (R >= 1) {
  let n = writes.length;
  await page.goto(BASE + '/viajes/vendidos/sld-0019', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Recordatorios' }).click();
  await page.getByText('Enviar itinerario final al cliente').click();
  await page.waitForTimeout(800);
  clicks.recordatorio = since(n);
  n = writes.length;
  await page.goto(BASE + '/mas/comisiones', { waitUntil: 'networkidle' });
  await page.locator('div.flex.items-center.pl-3', { hasText: 'One&Only Palmilla' }).getByRole('button', { name: 'El proveedor ya pagó a la agencia' }).click();
  await page.waitForTimeout(800);
  clicks.comision = since(n);
}
if (R >= 2) {
  let n = writes.length;
  await page.goto(BASE + '/clientes/nuevo', { waitUntil: 'networkidle' });
  const inputs = page.locator('main input');
  await inputs.nth(0).fill('Prueba');
  await inputs.nth(1).fill('Automatizada');
  await inputs.nth(2).fill('prueba.automatizada@ejemplo.test');
  await page.getByRole('button', { name: 'Crear cliente' }).click();
  await page.waitForTimeout(900);
  clicks.cliente = since(n);
  n = writes.length;
  await page.goto(BASE + '/viajes/proceso/trp-0015', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Se vendió/ }).click();
  await page.waitForTimeout(1200);
  clicks.vender = since(n);
}
let servicePost = null;
let flightPost = null;
if (R >= 3) await step('reservacion', async () => {
  // Captura completa de una reservación de hotel en el viaje de Ana (sld-0019)
  let n = writes.length;
  await page.goto(BASE + '/reserva/nueva?viaje=sld-0019', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Hotel/ }).first().click();
  await page.locator('main input').first().fill('Hotel Prueba Automatizada');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.locator('input[inputmode=decimal]').nth(1).fill('2500');
  await page.locator('button[role=tab]', { hasText: 'BRUTO' }).click();
  await page.getByRole('button', { name: '10%' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Confirmar y guardar/ }).click();
  await page.waitForTimeout(1500);
  clicks.reservacion = since(n);
  servicePost = writes.slice(n).find((w) => w.method === 'POST' && w.table === 'trip_services')?.body || null;
  // Vuelo con Montecito y 3 pasajeros: el precio guardado debe ser EXACTAMENTE el capturado (sin fee YTC)
  n = writes.length;
  await page.goto(BASE + '/reserva/nueva?viaje=sld-0019', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Vuelo/ }).first().click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.locator('input[inputmode=decimal]').nth(1).fill('1000');
  await page.locator('button[role=tab]', { hasText: 'Nomad' }).click(); // cambiar de agencia y regresar:
  await page.locator('button[role=tab]', { hasText: 'Montecito' }).click(); // antes esto sumaba $5 × pasajero
  await page.locator('button[role=tab]', { hasText: 'NETO' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Confirmar y guardar/ }).click();
  await page.waitForTimeout(1500);
  flightPost = writes.slice(n).find((w) => w.method === 'POST' && w.table === 'trip_services')?.body || null;
  // Cancelar un servicio existente
  n = writes.length;
  await page.goto(BASE + '/viajes/vendidos/sld-0019', { waitUntil: 'networkidle' });
  await page.locator('main button', { hasText: 'Cata privada en Chianti' }).first().click();
  await page.getByRole('button', { name: /Cancelar/ }).click();
  await page.waitForTimeout(1200);
  clicks.cancelar = since(n);
});

/* ---------- 3) Candado directo ---------- */
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__nomadTest);
const direct = await page.evaluate(async () => {
  const { supabaseAPI: A, supabase } = window.__nomadTest;
  const E = A.entities;
  // [nombre, fase mínima en que se permite (null = nunca antes de "full"), llamada]
  const tests = [
    ['TripReminder.update {completed}', 1, () => E.TripReminder.update('x', { completed: true })],
    ['TripService.update {paid_to_agency, fecha}', 1, () => E.TripService.update('x', { paid_to_agency: true, paid_to_agency_date: '2026-11-29' })],
    ['Task.create', 1, () => E.Task.create({ title: 'x', created_by: 'x' })],
    ['Task.update {completed}', 1, () => E.Task.update('x', { completed: true })],
    ['User.create (auto-alta)', 1, () => E.User.create({ email: 'x' })],
    ['Client.create', 2, () => E.Client.create({ first_name: 'X' })],
    ['Client.update', 2, () => E.Client.update('x', { notes: 'x' })],
    ['Trip.create', 2, () => E.Trip.create({ destination: 'X' })],
    ['Trip.update', 2, () => E.Trip.update('x', { stage: 'cotizando' })],
    ['SoldTrip.create', 2, () => E.SoldTrip.create({ client_name: 'X' })],
    ['TripService.create', 3, () => E.TripService.create({ sold_trip_id: 'x', price: 1, metadata: {} })],
    ['TripService.update {price}', 3, () => E.TripService.update('x', { price: 1 })],
    ['SoldTrip.update {total_price, total_commission}', 3, () => E.SoldTrip.update('x', { total_price: 1, total_commission: 1 })],
    ['TripService.update {paid_to_agent}', null, () => E.TripService.update('x', { paid_to_agent: true })],
    ['TripService.update {commission_paid}', null, () => E.TripService.update('x', { commission_paid: true })],
    ['TripService.update {amount_paid_to_supplier}', null, () => E.TripService.update('x', { amount_paid_to_supplier: 1 })],
    ['TripService.create {paid_to_agent}', null, () => E.TripService.create({ sold_trip_id: 'x', paid_to_agent: true })],
    ['SoldTrip.update {status}', null, () => E.SoldTrip.update('x', { status: 'pagado' })],
    ['SoldTrip.delete', null, () => E.SoldTrip.delete('x')],
    ['TripService.delete', null, () => E.TripService.delete('x')],
    ['Client.delete', null, () => E.Client.delete('x')],
    ['ClientPayment.create', null, () => E.ClientPayment.create({ amount: 1 })],
    ['SupplierPayment.create', null, () => E.SupplierPayment.create({ amount: 1 })],
    ['TripReminder.update {task}', null, () => E.TripReminder.update('x', { task: 'cambiar texto' })],
    ['storage.uploadFile', null, () => A.storage.uploadFile(new Blob(['x']))],
    ['from().insert', null, () => supabase.from('clients').insert({ a: 1 })],
    ['from().update', null, () => supabase.from('clients').update({ a: 1 }).eq('id', 'x')],
    ['rpc', null, () => supabase.rpc('x')],
  ];
  const out = [];
  for (const [name, from, fn] of tests) {
    let result;
    try { await fn(); result = 'pasó'; } catch (e) { result = /solo lectura/i.test(e.message) ? 'bloqueada' : `error: ${e.message}`; }
    out.push({ name, from, result });
  }
  const fn = await supabase.functions.invoke('push-register', { body: {} });
  out.push({ name: 'functions.invoke(push-register)', from: null, result: fn.error && /solo lectura/i.test(fn.error.message) ? 'bloqueada' : 'pasó' });
  return out;
});
await browser.close();

/* ---------- Resultados ---------- */
console.log(`\n=== Fase de escritura: ${LEVEL} ===`);
console.log('\n=== Candado directo (cada escritura contra la regla de la fase) ===');
let directOk = true;
for (const t of direct) {
  const expected = t.from != null && R >= t.from ? 'pasó' : 'bloqueada';
  const ok = t.result === expected;
  directOk &&= ok;
  console.log(` ${ok ? '✓' : '✖'} ${t.name}: ${t.result}${ok ? '' : ` (se esperaba: ${expected})`}`);
}

// Las escrituras directas del punto 3 también llegan a la red cuando se permiten: se validan igual.
const rules = NET[LEVEL] || {};
const badWrites = writes.filter((w) => {
  const r = rules[w.table];
  if (!r) return true;
  const fields = w.method === 'POST' ? r.post : r.patch;
  if (fields === undefined) return true;
  return fields && !w.keys.every((k) => fields.includes(k));
});

if (R >= 1) console.log('\n=== Clics reales ===\n' + Object.entries(clicks).map(([k, v]) => ` · ${k}: ${v.join(' → ') || '(nada)'}`).join('\n'));
if (servicePost) {
  const m = servicePost.metadata || {};
  console.log('\n=== Reservación guardada (igual que ServiceForm) ===');
  console.log(` service_name=${servicePost.service_name} · price=${servicePost.price} · commission=${servicePost.commission} · payment_type=${servicePost.payment_type}`);
  console.log(` start_date=${servicePost.start_date} · end_date=${servicePost.end_date} · created_by=${servicePost.created_by}`);
  console.log(` metadata: hotel_name=${m.hotel_name} · check_in=${m.check_in} · check_out=${m.check_out} · nights=${m.nights} · reservation_status=${m.reservation_status} · booked_by=${m.booked_by} · ytc_fee=${m.ytc_fee}`);
  if (flightPost) console.log(` vuelo: price=${flightPost.price} · pasajeros=${flightPost.metadata?.passengers} · booked_by=${flightPost.metadata?.booked_by} · consolidador=${flightPost.metadata?.flight_consolidator} · ytc_fee=${flightPost.metadata?.ytc_fee}`);
  console.log(` metadata sin campos base duplicados: ${['price', 'commission', 'total_price', 'notes', 'service_type', 'sold_trip_id'].every((k) => !(k in m)) ? 'sí ✓' : 'NO ✖'}`);
}

const trip = db.sold_trips.find((t) => t.id === 'sld-0019');
const flows = [];
if (R >= 1) {
  flows.push(['recordatorio', clicks.recordatorio?.join() === 'PATCH trip_reminders {completed}']);
  flows.push(['comisión', clicks.comision?.join() === 'PATCH trip_services {paid_to_agency,paid_to_agency_date}']);
}
if (R >= 2) {
  flows.push(['crear cliente', clicks.cliente?.length === 1 && /^POST clients \{.*created_by.*email.*first_name.*last_name/.test(clicks.cliente[0])]);
  flows.push(['vender (SoldTrip y luego etapa)', clicks.vender?.length === 2 && clicks.vender[0].startsWith('POST sold_trips') && clicks.vender[1] === 'PATCH trips {stage}']);
}
if (R >= 3) {
  flows.push(['reservación + recálculo de totales', clicks.reservacion?.length === 2 && clicks.reservacion[0].startsWith('POST trip_services') && clicks.reservacion[1] === 'PATCH sold_trips {total_commission,total_price}']);
  flows.push(['datos de la reservación', !!servicePost && servicePost.price === 2500 && servicePost.commission === 250 && servicePost.payment_type === 'bruto'
    && servicePost.service_name === 'Hotel Prueba Automatizada' && servicePost.start_date === trip.start_date && servicePost.end_date === trip.end_date
    && servicePost.metadata?.reservation_status === 'reservado' && servicePost.metadata?.ytc_fee === 0 && !('price' in (servicePost.metadata || {}))]);
  flows.push(['vuelo Montecito sin fee YTC (precio = capturado)', !!flightPost && flightPost.price === 1000 && flightPost.metadata?.ytc_fee === 0
    && flightPost.metadata?.flight_consolidator === 'ytc' && flightPost.metadata?.booked_by === 'montecito' && Number(flightPost.metadata?.passengers) === 3]);
  flows.push(['cancelar servicio + recálculo', clicks.cancelar?.length === 2 && clicks.cancelar[0] === 'PATCH trip_services {metadata,reservation_status}' && clicks.cancelar[1] === 'PATCH sold_trips {total_commission,total_price}']);
}
if (flows.length) {
  console.log('\n=== Flujos ===');
  flows.forEach(([n, ok]) => console.log(` ${ok ? '✓' : '✖'} ${n}`));
}
console.log('\n=== Escrituras fuera de lo permitido que llegaron a la red ===', badWrites.length ? badWrites.map((w) => `${w.method} ${w.table} {${w.keys}}`) : 'ninguna ✓');
console.log('=== Funciones llamadas ===', fnCalls.length ? fnCalls : 'ninguna ✓');
console.log('=== Problemas de interfaz ===', uiProblems.length ? uiProblems : 'ninguno ✓');
console.log('=== Errores JS ===', errors.length ? errors : 'ninguno ✓');
const ok = directOk && !badWrites.length && !fnCalls.length && !uiProblems.length && !errors.length && flows.every(([, f]) => f);
console.log(ok ? `\nRESULTADO: ✓ candado verificado (fase ${LEVEL})` : '\nRESULTADO: ✖ revisar');
process.exit(ok ? 0 : 1);
