// MODO SOLO LECTURA — candado de la capa de datos de Nomad App.
//
// Reemplaza (por alias en mobile/vite.config.js) a "@/api/supabaseClient" cuando la app está
// conectada a la base de datos REAL del CRM y VITE_MOBILE_READONLY no es "false".
//
// Reexporta el cliente real del CRM (mismas tablas, mismos filtros), pero:
//   • entities.*.create / bulkCreate / update / delete / hardDelete → lanzan ReadOnlyError
//   • storage: subir o borrar archivos → bloqueado
//   • supabase.from(t).insert / update / upsert / delete, supabase.rpc → bloqueado
//   • supabase.functions.invoke → solo "askCrm" (consulta existente, no escribe en la base)
// Así, aunque una pantalla o un hook compartido del CRM intente escribir, la escritura
// nunca sale del teléfono. Las lecturas pasan sin cambios.
import { supabaseAPI as realAPI, supabase as realClient } from '../../../src/api/supabaseClient.js';

export class ReadOnlyError extends Error {
  constructor(what) {
    super(`Modo solo lectura: ${what} está deshabilitado por ahora.`);
    this.name = 'ReadOnlyError';
    this.readOnly = true;
  }
}

const WRITE_METHODS = ['create', 'bulkCreate', 'update', 'delete', 'hardDelete'];
const ALLOWED_FUNCTIONS = new Set(['askCrm']);

const blocked = (what) => () => Promise.reject(new ReadOnlyError(what));

const entities = Object.fromEntries(
  Object.entries(realAPI.entities).map(([name, methods]) => [
    name,
    Object.fromEntries(
      Object.entries(methods).map(([m, fn]) => [m, WRITE_METHODS.includes(m) ? blocked(`guardar en ${name}`) : fn])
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
