#!/usr/bin/env node
// Arma el AMBIENTE DE PRUEBAS (staging) de Nomad App en un proyecto de Supabase separado,
// usando la Management API de Supabase (api.supabase.com).
//
// Candados de seguridad (no se pueden saltar con opciones):
//   • Producción (PROD_REF) SOLO se consulta con SELECT de catálogo (estructura, nunca datos de clientes).
//   • Todas las escrituras van a STAGING_REF, y solo si ese proyecto se llama con "staging", "prueba" o "test".
//   • STAGING_REF no puede ser igual a PROD_REF.
//
// Variables:
//   STAGING_REF   identificador del proyecto de pruebas (p. ej. abcdefghijklmnop)
//   PROD_REF      identificador del proyecto de producción (solo lectura de estructura)
//   SUPABASE_ACCESS_TOKEN  token personal de Supabase (en esta sesión lo inyecta el proxy de forma segura)
//
// Comandos:
//   node mobile/scripts/staging/staging.mjs check
//   node mobile/scripts/staging/staging.mjs schema          → lee la estructura de producción y genera el SQL
//   node mobile/scripts/staging/staging.mjs apply-schema    → crea esa estructura en staging (sin datos)
//   node mobile/scripts/staging/staging.mjs apply-proposals → push + eventos (proposals/001, 002) en staging
//   node mobile/scripts/staging/staging.mjs seed --agent correo@nomadtravel.mx [--agent otro@...]
//                                                           → datos 100% ficticios a nombre de cuentas de prueba
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(here, '..', '..');
const OUT_DIR = path.join(mobileDir, 'supabase', 'staging');
const API = 'https://api.supabase.com/v1';
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'inyectado-por-el-proxy';
const STAGING_REF = process.env.STAGING_REF || '';
const PROD_REF = process.env.PROD_REF || '';

const die = (m) => { console.error(`✖ ${m}`); process.exit(1); };

async function api(method, p, body) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`${method} ${p} → ${res.status}: ${typeof data === 'string' ? data : JSON.stringify(data)}`);
  return data;
}

// --- Candados ---
async function assertStaging() {
  if (!STAGING_REF) die('Falta STAGING_REF');
  if (PROD_REF && STAGING_REF === PROD_REF) die('STAGING_REF es igual a PROD_REF. Me niego a escribir en producción.');
  const proj = await api('GET', `/projects/${STAGING_REF}`);
  if (!/staging|prueba|pruebas|test/i.test(proj?.name || '')) {
    die(`El proyecto ${STAGING_REF} se llama "${proj?.name}". Por seguridad, el proyecto de pruebas debe llamarse con "staging", "prueba" o "test".`);
  }
  return proj;
}
const isReadOnly = (sql) => /^\s*(select|with)\b/i.test(sql) && !/;\s*\S/.test(sql.trim().replace(/;\s*$/, '')) && !/\b(insert|update|delete|drop|alter|create|grant|revoke|truncate)\b/i.test(sql);

async function queryProdReadOnly(sql) {
  if (!PROD_REF) die('Falta PROD_REF');
  if (!isReadOnly(sql)) die('Consulta a producción rechazada: solo se permiten SELECT de lectura.');
  return api('POST', `/projects/${PROD_REF}/database/query`, { query: sql });
}
async function queryStaging(sql) {
  await assertStagingOnce();
  return api('POST', `/projects/${STAGING_REF}/database/query`, { query: sql });
}
let stagingChecked = null;
const assertStagingOnce = () => (stagingChecked ||= assertStaging());

// --- 1) Estructura de producción → SQL (sin datos) ---
const Q_COLUMNS = `select c.relname as tbl, a.attname as col, format_type(a.atttypid, a.atttypmod) as typ, a.attnotnull as notnull,
  pg_get_expr(d.adbin, d.adrelid) as def, a.attnum as pos, c.relrowsecurity as rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname, a.attnum`;
const Q_CONSTRAINTS = `select conrelid::regclass::text as tbl, conname, contype, pg_get_constraintdef(oid) as def
from pg_constraint where connamespace = 'public'::regnamespace and contype in ('p', 'u', 'c') order by conrelid::regclass::text, conname`;
const Q_POLICIES = `select tablename as tbl, policyname, permissive, roles::text as roles, cmd, qual, with_check from pg_policies where schemaname = 'public' order by tablename, policyname`;
const Q_BUCKETS = `select id, name, public from storage.buckets order by id`;

export function buildSchemaSql({ columns, constraints, policies, buckets }) {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const tables = [...new Set(columns.map((c) => c.tbl))];
  const out = [
    '-- ⚠️ GENERADO desde la ESTRUCTURA de producción (sin datos). No editar a mano.',
    '-- Regenerar: node mobile/scripts/staging/staging.mjs schema',
    'create extension if not exists "uuid-ossp";',
    'create extension if not exists pgcrypto;',
    '',
  ];
  const seqs = new Set();
  for (const c of columns) {
    const m = /nextval\('([^']+)'::regclass\)/.exec(c.def || '');
    if (m) seqs.add(m[1]);
  }
  for (const s of seqs) out.push(`create sequence if not exists ${s};`);
  for (const t of tables) {
    const cols = columns.filter((c) => c.tbl === t).map((c) => `  ${q(c.col)} ${c.typ}${c.def ? ` default ${c.def}` : ''}${c.notnull ? ' not null' : ''}`);
    const cons = constraints.filter((k) => k.tbl === t || k.tbl === `public.${t}`).map((k) => `  constraint ${q(k.conname)} ${k.def}`);
    out.push(`create table if not exists public.${q(t)} (\n${[...cols, ...cons].join(',\n')}\n);`);
    if (columns.find((c) => c.tbl === t)?.rls) out.push(`alter table public.${q(t)} enable row level security;`);
  }
  out.push('');
  for (const p of policies) {
    const roles = String(p.roles).replace(/[{}]/g, '').split(',').filter(Boolean).join(', ') || 'public';
    out.push(`create policy ${q(p.policyname)} on public.${q(p.tbl)} as ${p.permissive === 'PERMISSIVE' ? 'permissive' : 'restrictive'} for ${p.cmd.toLowerCase()} to ${roles}${p.qual ? ` using (${p.qual})` : ''}${p.with_check ? ` with check (${p.with_check})` : ''};`);
  }
  out.push('');
  for (const b of buckets) out.push(`insert into storage.buckets (id, name, public) values ('${b.id}', '${b.name}', ${b.public}) on conflict (id) do nothing;`);
  return out.join('\n') + '\n';
}

// --- 2) Datos ficticios → SQL ---
const SEED_ID = /^(usr|cli|trp|sld|svc|cpy|spy|cpp|rem|sup|crd|opt|sct)-\d{4}$/;
const uuidFor = (s) => {
  const h = crypto.createHash('sha1').update(`nomad-staging:${s}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
function remap(v, emailMap) {
  if (Array.isArray(v)) return v.map((x) => remap(x, emailMap));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remap(x, emailMap)]));
  if (typeof v === 'string') {
    if (SEED_ID.test(v)) return uuidFor(v);
    if (emailMap[v]) return emailMap[v];
  }
  return v;
}

export function buildSeedSql(seed, tableColumns, emailMap) {
  const out = ['-- Datos 100% FICTICIOS para el ambiente de pruebas (generado).', 'begin;'];
  for (const [table, rows] of Object.entries(seed)) {
    const cols = tableColumns[table];
    if (!cols || !rows.length) continue;
    const mapped = remap(rows, emailMap);
    const keys = [...new Set(mapped.flatMap((r) => Object.keys(r)))].filter((k) => cols.includes(k));
    if (!keys.length) continue;
    const list = keys.map((k) => `"${k}"`).join(', ');
    const json = JSON.stringify(mapped).replace(/\$seed\$/g, '');
    out.push(`insert into public."${table}" (${list})\n  select ${list} from jsonb_populate_recordset(null::public."${table}", $seed$${json}$seed$::jsonb)\n  on conflict do nothing;`);
  }
  out.push('commit;');
  return out.join('\n') + '\n';
}

// --- CLI ---
async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  if (cmd === 'check') {
    const proj = await assertStaging();
    console.log(`✓ Staging: ${proj.name} (${STAGING_REF}), región ${proj.region}`);
    if (PROD_REF) console.log(`✓ Producción (solo lectura de estructura): ${(await api('GET', `/projects/${PROD_REF}`)).name}`);
    return;
  }
  if (cmd === 'schema') {
    const [columns, constraints, policies, buckets] = await Promise.all([Q_COLUMNS, Q_CONSTRAINTS, Q_POLICIES, Q_BUCKETS].map(queryProdReadOnly));
    const sql = buildSchemaSql({ columns, constraints, policies, buckets });
    fs.writeFileSync(path.join(OUT_DIR, 'schema.generated.sql'), sql);
    console.log(`✓ ${new Set(columns.map((c) => c.tbl)).size} tablas, ${policies.length} políticas, ${buckets.length} buckets → supabase/staging/schema.generated.sql`);
    return;
  }
  if (cmd === 'apply-schema') {
    const sql = fs.readFileSync(path.join(OUT_DIR, 'schema.generated.sql'), 'utf8');
    await queryStaging(sql);
    console.log('✓ Estructura creada en staging');
    return;
  }
  if (cmd === 'apply-proposals') {
    for (const f of ['001_push_notifications.sql', '002_team_events.sql']) {
      await queryStaging(fs.readFileSync(path.join(mobileDir, 'supabase', 'proposals', f), 'utf8'));
      console.log(`✓ ${f} aplicado en staging`);
    }
    return;
  }
  if (cmd === 'seed') {
    const agents = args.flatMap((a, i) => (a === '--agent' ? [args[i + 1]] : [])).filter(Boolean).map((e) => e.toLowerCase());
    if (!agents.length) die('Indica al menos una cuenta de prueba: --agent correo@dominio');
    const { buildSeed, DEMO_AGENT, OTHER_AGENT } = await import(path.join(mobileDir, 'src', 'data', 'seed.js'));
    const emailMap = { [DEMO_AGENT.email]: agents[0], ...(agents[1] ? { [OTHER_AGENT.email]: agents[1] } : {}) };
    const cols = await queryStaging(`select table_name as tbl, column_name as col from information_schema.columns where table_schema = 'public'`);
    const tableColumns = {};
    for (const r of cols) (tableColumns[r.tbl] ||= []).push(r.col);
    const sql = buildSeedSql(buildSeed(), tableColumns, emailMap);
    fs.writeFileSync(path.join(OUT_DIR, 'seed.generated.sql'), sql);
    await queryStaging(sql);
    console.log(`✓ Datos ficticios cargados en staging para: ${agents.join(', ')}`);
    return;
  }
  console.log('Comandos: check | schema | apply-schema | apply-proposals | seed --agent correo');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => die(e.message));
