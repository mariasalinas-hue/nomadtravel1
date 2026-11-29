// Doble de src/api/supabaseClient.js para el MODO DEMO de la app móvil.
//
// Implementa la MISMA interfaz que `supabaseAPI` (entities.<X>.list / filter / get /
// create / bulkCreate / update / delete / hardDelete, storage.uploadFile) sobre un
// almacén en memoria, persistido en localStorage del dispositivo.
//
// ✔ Nunca hace llamadas de red. ✔ Nunca toca la base de datos de producción.
// Así la lógica reutilizada del CRM (recalculos de totales, hooks de SoldTripDetail)
// corre sin cambios contra datos ficticios.
import { buildSeed } from './seed';

const STORAGE_KEY = 'nomad_mock_db_v1';
const LATENCY_MS = 120; // simula red para ver estados de carga

// Mismas banderas que el registro real de entidades (src/api/supabaseClient.js)
const ENTITY_TABLES = {
  User: ['users', { hasIsDeleted: false, hasCreatedDate: false }],
  Client: ['clients'],
  Trip: ['trips'],
  SoldTrip: ['sold_trips'],
  Task: ['tasks', { hasIsDeleted: false }],
  TripService: ['trip_services', { hasIsDeleted: false }],
  ClientPayment: ['client_payments', { hasIsDeleted: false }],
  ClientPaymentPlan: ['client_payment_plan'],
  SupplierPayment: ['supplier_payments', { hasIsDeleted: false }],
  GroupMember: ['group_members', { hasIsDeleted: false }],
  Supplier: ['suppliers'],
  SupplierContact: ['supplier_contacts'],
  SupplierDocument: ['supplier_documents'],
  Reminder: ['reminders'],
  Credential: ['credentials'],
  PersonalCredential: ['personal_credentials'],
  Review: ['reviews'],
  Attendance: ['attendance'],
  FamTrip: ['fam_trips'],
  IndustryFair: ['industry_fairs'],
  Commission: ['commissions'],
  TravelDocument: ['travel_documents'],
  LearningMaterial: ['learning_materials'],
  TripNote: ['trip_notes'],
  TripDocumentFile: ['trip_document_files'],
  TripReminder: ['trip_reminders'],
  ErrorReport: ['error_reports', { hasIsDeleted: false }],
  SharedTripForm: ['shared_trip_forms', { hasIsDeleted: false, hasCreatedDate: false }],
  ServiceDropdownOption: ['service_dropdown_options', { hasIsDeleted: false, hasCreatedDate: false }],
};

let db = null;

function load() {
  if (db) return db;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) db = JSON.parse(raw);
  } catch { /* noop */ }
  if (!db) {
    db = buildSeed();
    persist();
  }
  return db;
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch { /* cuota llena: se queda en memoria */ }
}

export function resetMockDatabase() {
  db = buildSeed();
  persist();
}

const wait = () => new Promise((r) => setTimeout(r, LATENCY_MS));
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const uuid = () =>
  (globalThis.crypto?.randomUUID?.() ||
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    }));

function table(name) {
  const d = load();
  if (!d[name]) d[name] = [];
  return d[name];
}

function sortRows(rows, orderBy, options) {
  const out = [...rows];
  let field = 'created_date';
  let desc = true;
  if (orderBy) {
    desc = orderBy.startsWith('-');
    field = desc ? orderBy.slice(1) : orderBy;
  } else if (options.hasCreatedDate === false) {
    field = 'id';
    desc = false;
  }
  out.sort((a, b) => {
    const av = a[field] ?? '';
    const bv = b[field] ?? '';
    if (av === bv) return 0;
    return (av > bv ? 1 : -1) * (desc ? -1 : 1);
  });
  return out;
}

function matches(row, filters) {
  return Object.entries(filters).every(([key, value]) => {
    if (Array.isArray(value)) return value.includes(row[key]);
    if (value && typeof value === 'object' && Array.isArray(value.in)) return value.in.includes(row[key]);
    return row[key] === value;
  });
}

function createEntityMethods(tableName, options = {}) {
  const visible = (rows, filters = {}) =>
    options.hasIsDeleted !== false && !Object.prototype.hasOwnProperty.call(filters, 'is_deleted')
      ? rows.filter((r) => r.is_deleted !== true)
      : rows;

  return {
    list: async (orderBy = null) => {
      await wait();
      return clone(sortRows(visible(table(tableName)), orderBy, options));
    },
    filter: async (filters = {}) => {
      await wait();
      return clone(sortRows(visible(table(tableName), filters).filter((r) => matches(r, filters)), null, options));
    },
    get: async (id) => {
      await wait();
      const row = table(tableName).find((r) => r.id === id);
      if (!row) throw new Error(`No se encontró el registro (${tableName})`);
      return clone(row);
    },
    create: async (newData) => {
      await wait();
      const now = new Date().toISOString();
      const row = {
        id: uuid(),
        ...(options.hasCreatedDate !== false ? { created_date: now, updated_date: now } : {}),
        ...(options.hasIsDeleted !== false ? { is_deleted: false } : {}),
        ...clone(newData),
      };
      table(tableName).push(row);
      persist();
      return clone(row);
    },
    bulkCreate: async (items) => {
      const out = [];
      for (const it of items) out.push(await createEntityMethods(tableName, options).create(it));
      return out;
    },
    update: async (id, updates) => {
      await wait();
      const rows = table(tableName);
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) throw new Error(`No se encontró el registro (${tableName})`);
      rows[i] = { ...rows[i], ...clone(updates), ...(options.hasCreatedDate !== false ? { updated_date: new Date().toISOString() } : {}) };
      persist();
      return clone(rows[i]);
    },
    delete: async (id) => {
      await wait();
      const rows = table(tableName);
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) return { success: true };
      if (options.hasIsDeleted !== false) rows[i] = { ...rows[i], is_deleted: true };
      else rows.splice(i, 1);
      persist();
      return { success: true };
    },
    hardDelete: async (id) => {
      await wait();
      const rows = table(tableName);
      const i = rows.findIndex((r) => r.id === id);
      if (i >= 0) rows.splice(i, 1);
      persist();
      return { success: true };
    },
  };
}

export const createSupabaseAPI = () => ({
  storage: {
    uploadFile: async (file, bucket = 'documents') => {
      await wait();
      const name = `${Date.now()}-${file?.name || 'archivo'}`;
      return { file_url: URL.createObjectURL(file), file_path: `${bucket}/${name}`, file_name: file?.name || name };
    },
    deleteFile: async () => ({ success: true }),
    getPublicUrl: (path) => path,
  },
  entities: Object.fromEntries(
    Object.entries(ENTITY_TABLES).map(([name, [tableName, opts]]) => [name, createEntityMethods(tableName, opts)])
  ),
});

export const supabaseAPI = createSupabaseAPI();

// Cliente "crudo" mínimo: solo lo que usan módulos compartidos (AskCrm -> functions.invoke).
export const supabase = {
  functions: {
    invoke: async (name, { body } = {}) => {
      await new Promise((r) => setTimeout(r, 700));
      if (name === 'askCrm') {
        const r = body?.context?.resumen || {};
        return {
          data: {
            answer:
              `**Modo demo** — respuesta simulada (no se llamó a ninguna IA).\n\n` +
              `Con tus datos ficticios: tienes ${r.viajes_vendidos ?? '—'} viajes vendidos por ` +
              `$${(r.ventas_totales_usd ?? 0).toLocaleString()} USD y $${(r.comisiones_totales_usd ?? 0).toLocaleString()} USD en comisiones.`,
          },
          error: null,
        };
      }
      return { data: null, error: { message: `Función ${name} no disponible en modo demo` } };
    },
  },
  from: () => {
    throw new Error('supabase.from() no está disponible en modo demo; usa supabaseAPI.entities');
  },
};

export default supabaseAPI;
