#!/usr/bin/env node
// Sincroniza a la app móvil los catálogos de servicios que viven DENTRO de
// src/components/soldtrips/ServiceForm.jsx (Corsario del CRM de escritorio).
//
// Esas constantes no están exportadas en el CRM; en lugar de copiarlas a mano
// (y que se desincronicen), este script extrae el bloque tal cual y lo escribe
// como módulo exportado en mobile/src/shared/corsario/serviceCatalogs.generated.js
//
// Uso:  npm run mobile:sync-shared   (correr después de traer cambios de main)
//
// Si el CRM algún día exporta estas constantes desde un módulo compartido,
// este script se elimina y la app importa directo de ahí.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const src = path.join(root, 'src/components/soldtrips/ServiceForm.jsx');
const out = path.join(root, 'mobile/src/shared/corsario/serviceCatalogs.generated.js');

const code = fs.readFileSync(src, 'utf8');
const start = code.indexOf('const SERVICE_TYPES');
const end = code.indexOf('export default function ServiceForm');
if (start < 0 || end < 0 || end < start) {
  console.error('✖ No encontré el bloque de catálogos en ServiceForm.jsx. Revisa si cambió su estructura.');
  process.exit(1);
}

let block = code.slice(start, end).trimEnd();
// Exportar cada declaración de nivel superior (const X = / function x()
block = block.replace(/^const ([A-Z_a-z]+)/gm, 'export const $1').replace(/^function ([a-zA-Z]+)/gm, 'export function $1');

const header = `// ⚠️ ARCHIVO GENERADO — no editar a mano.
// Origen: src/components/soldtrips/ServiceForm.jsx (CRM de escritorio)
// Regenerar con: npm run mobile:sync-shared

`;
fs.mkdirSync(path.dirname(out), { recursive: true });
const next = header + block + '\n';
const prev = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
fs.writeFileSync(out, next);
const names = [...block.matchAll(/^export (?:const|function) ([A-Za-z_]+)/gm)].map((x) => x[1]);
console.log(`${prev === next ? '✓ Sin cambios' : '✓ Actualizado'}: ${path.relative(root, out)}`);
console.log('  Exporta:', names.join(', '));
