// CANDADO DE ESCRITURA — capa de datos de Nomad App conectada al CRM real.
//
// Reemplaza (por alias en mobile/vite.config.js) a "@/api/supabaseClient" cuando la app usa la base
// REAL del CRM y la fase de escritura no es "full". Reexporta el cliente real del CRM (mismas tablas,
// mismos filtros; las lecturas pasan sin cambios), pero cada escritura se revisa contra una lista
// explícita por fase (WRITE_RULES). Lo que no está en la lista se rechaza DENTRO del teléfono:
//   • entities.*.create / bulkCreate / update / delete / hardDelete fuera de la lista → ReadOnlyError
//   • update con campos fuera de los permitidos (p. ej. tocar el precio al reportar una comisión) → ReadOnlyError
//   • storage (subir/borrar), supabase.from(t).insert/update/upsert/delete, rpc → siempre bloqueado
//   • supabase.functions.invoke → solo "askCrm" (consulta existente, no escribe en la base)
import { supabaseAPI as realAPI, supabase as realClient } from '../../../src/api/supabaseClient.js';

export class ReadOnlyError extends Error {
  constructor(what) {
    super(`Modo solo lectura: ${what} está deshabilitado por ahora.`);
    this.name = 'ReadOnlyError';
    this.readOnly = true;
  }
}

const LEVEL = __NOMAD_WRITE_LEVEL__;
const ALLOWED_FUNCTIONS = new Set(['askCrm']);

// Escrituras permitidas por fase. fields = campos que puede tocar un update (si se omite, cualquiera).
const RULES_2A = [
  { entity: 'TripReminder', method: 'update', fields: ['completed'] }, // marcar recordatorio del viaje
  { entity: 'TripService', method: 'update', fields: ['paid_to_agency', 'paid_to_agency_date'] }, // "proveedor pagó a la agencia"
  { entity: 'Task', method: 'create' },
  { entity: 'Task', method: 'update', fields: ['completed'] },
  { entity: 'User', method: 'create' }, // auto-alta de agente (misma que el CRM, solo si no existe)
];
const RULES_2B = [
  ...RULES_2A,
  { entity: 'Client', method: 'create' },
  { entity: 'Client', method: 'update' },
  { entity: 'Trip', method: 'create' },
  { entity: 'Trip', method: 'update' },
  { entity: 'SoldTrip', method: 'create' }, // al marcar una cotización como vendida
];
// Campos de un servicio que la captura puede escribir: el payload de ServiceForm (buildServicePayload),
// cancelar (reservation_status + metadata) y el reporte de la agente (paid_to_agency).
// NO incluye paid_to_agent / commission_paid (los marca administración) ni amount_paid_to_supplier
// (lo calcula el CRM con los pagos a proveedor).
const SERVICE_FIELDS = ['service_type', 'service_name', 'sold_trip_id', 'price', 'commission', 'payment_type', 'notes',
  'payment_date', 'start_date', 'end_date', 'metadata', 'reservation_status', 'paid_to_agency', 'paid_to_agency_date', 'created_by'];
const RULES_2C = [
  ...RULES_2B,
  { entity: 'TripService', method: 'create', fields: SERVICE_FIELDS },
  { entity: 'TripService', method: 'update', fields: SERVICE_FIELDS },
  // Totales del viaje que recalcula el CRM al guardar un servicio (updateSoldTripTotalsFromServices)
  { entity: 'SoldTrip', method: 'update', fields: ['total_price', 'total_commission'] },
];
export const WRITE_RULES = { none: [], '2a': RULES_2A, '2b': RULES_2B, '2c': RULES_2C };

const WRITE_METHODS = ['create', 'bulkCreate', 'update', 'delete', 'hardDelete'];

function allowed(entity, method, args) {
  const rules = WRITE_RULES[LEVEL] || [];
  return rules.some((r) => {
    if (r.entity !== entity || r.method !== method) return false;
    if (!r.fields) return true;
    const data = method === 'update' ? args[1] : args[0];
    return data && typeof data === 'object' && Object.keys(data).every((k) => r.fields.includes(k));
  });
}

const blocked = (what) => () => Promise.reject(new ReadOnlyError(what));

const entities = Object.fromEntries(
  Object.entries(realAPI.entities).map(([name, methods]) => [
    name,
    Object.fromEntries(
      Object.entries(methods).map(([m, fn]) => [
        m,
        WRITE_METHODS.includes(m)
          ? (...args) => (allowed(name, m, args) ? fn(...args) : Promise.reject(new ReadOnlyError(`guardar en ${name}`)))
          : fn,
      ])
    ),
  ])
);

const storage = Object.fromEntries(
  Object.entries(realAPI.storage || {}).map(([m, fn]) => [m, /upload|delete|remove/i.test(m) ? blocked('subir o borrar archivos') : fn])
);

export const supabaseAPI = { ...realAPI, entities, storage };

const QUERY_WRITES = new Set(['insert', 'update', 'upsert', 'delete']);

export const supabase = new Proxy(realClient, {
  get(target, prop) {
    if (prop === 'from') {
      return (table) => {
        const builder = target.from(table);
        return new Proxy(builder, {
          get(b, p) {
            if (QUERY_WRITES.has(p)) return () => { throw new ReadOnlyError(`modificar ${table}`); };
            const v = b[p];
            return typeof v === 'function' ? v.bind(b) : v;
          },
        });
      };
    }
    if (prop === 'rpc') return () => { throw new ReadOnlyError('ejecutar funciones de base de datos'); };
    if (prop === 'functions') {
      return {
        invoke: (name, opts) =>
          ALLOWED_FUNCTIONS.has(name) ? target.functions.invoke(name, opts) : Promise.resolve({ data: null, error: new ReadOnlyError(`la función ${name}`) }),
      };
    }
    if (prop === 'storage') {
      return {
        from: (bucket) => {
          const s = target.storage.from(bucket);
          return new Proxy(s, {
            get(o, p) {
              if (['upload', 'update', 'remove', 'move', 'copy'].includes(p)) return () => Promise.reject(new ReadOnlyError('subir o borrar archivos'));
              const v = o[p];
              return typeof v === 'function' ? v.bind(o) : v;
            },
          });
        },
      };
    }
    const v = target[prop];
    return typeof v === 'function' ? v.bind(target) : v;
  },
});

export const createSupabaseAPI = () => supabaseAPI;
export default supabaseAPI;
