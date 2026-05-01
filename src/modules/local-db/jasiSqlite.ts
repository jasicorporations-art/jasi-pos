import initSqlJs from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";

type SqlStatement = {
  bind(values?: unknown[]): void;
  step(): boolean;
  getAsObject(): Record<string, unknown>;
  free(): void;
  run(values?: unknown[]): void;
};

/** Subconjunto de la API sql.js usada en JASI (tipado local sin @types/sql.js). */
export type JasiSqlDb = {
  run(sql: string, params?: unknown[]): void;
  exec(sql: string): { columns?: string[]; values?: unknown[][] }[];
  export(): Uint8Array;
  close(): void;
  prepare(sql: string): SqlStatement;
};

type SqlJsModule = {
  Database: new (data?: Uint8Array | null) => JasiSqlDb;
};

let sqlModulePromise: Promise<SqlJsModule> | null = null;
let db: JasiSqlDb | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

const IDB_DB = "jasi-pos-local-sqlite";
const IDB_STORE = "sqlite_file";
const IDB_KEY = "jasi.sqlite";

function getElectronApi(): Window["electronAPI"] {
  return typeof window !== "undefined" ? window.electronAPI : undefined;
}

function isElectronFileStore(): boolean {
  return !!getElectronApi()?.isElectronDesktop && !!getElectronApi()?.readLocalSqlite;
}

function normalizeSqliteBytes(data: unknown): Uint8Array | null {
  if (data == null) return null;
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  const rec = data as { type?: string; data?: number[] };
  if (rec.type === "Buffer" && Array.isArray(rec.data)) return new Uint8Array(rec.data);
  return null;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_DB, 1);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB error"));
    req.onupgradeneeded = () => {
      req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
  });
}

async function loadFile(): Promise<Uint8Array | null> {
  const api = getElectronApi();
  if (isElectronFileStore() && api?.readLocalSqlite) {
    const raw = await api.readLocalSqlite();
    return normalizeSqliteBytes(raw);
  }

  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, "readonly");
    const get = tx.objectStore(IDB_STORE).get(IDB_KEY);
    get.onsuccess = () => resolve((get.result as Uint8Array | undefined) ?? null);
    get.onerror = () => reject(get.error ?? new Error("IndexedDB read error"));
  });
}

async function saveFile(buf: Uint8Array) {
  const api = getElectronApi();
  if (isElectronFileStore() && api?.writeLocalSqlite) {
    await api.writeLocalSqlite(buf);
    return;
  }

  const idb = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(buf, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write error"));
  });
}

export function scheduleSqlitePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      if (db) void saveFile(db.export());
    } catch {
      /* ignore persistence errors — next write will retry */
    }
  }, 250);
}

async function getSqlModule(): Promise<SqlJsModule> {
  if (!sqlModulePromise) {
    sqlModulePromise = initSqlJs({
      locateFile: (file: string) => (file.endsWith(".wasm") ? wasmUrl : file)
    }) as Promise<SqlJsModule>;
  }
  return sqlModulePromise;
}

function applyMigrations(database: JasiSqlDb) {
  const verRow = database.exec("PRAGMA user_version");
  let ver = 0;
  if (verRow[0]?.values?.[0]?.[0] != null) {
    ver = Number(verRow[0].values[0][0]);
  }
  if (ver < 1) {
    database.run(`
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY NOT NULL,
        company_id TEXT NOT NULL,
        name TEXT NOT NULL,
        barcode TEXT NOT NULL,
        sale_price REAL NOT NULL,
        stock REAL NOT NULL,
        min_stock REAL NOT NULL,
        remote_updated_at TEXT,
        UNIQUE(company_id, barcode)
      );
      CREATE INDEX IF NOT EXISTS idx_products_company ON products(company_id);
      CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(company_id, barcode);
      CREATE INDEX IF NOT EXISTS idx_products_name ON products(company_id, name);

      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY NOT NULL,
        company_id TEXT NOT NULL,
        store_id TEXT NOT NULL,
        nombre_completo_o_razon_social TEXT NOT NULL,
        identificacion_fiscal TEXT,
        telefono TEXT,
        email TEXT,
        direccion TEXT,
        sync_status TEXT NOT NULL DEFAULT 'synced',
        remote_updated_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_customers_scope ON customers(company_id, store_id);

      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY NOT NULL,
        company_id TEXT NOT NULL,
        branch_id TEXT NOT NULL,
        cashier_id TEXT NOT NULL,
        total REAL NOT NULL,
        payment_method TEXT NOT NULL,
        cash_amount REAL NOT NULL DEFAULT 0,
        card_amount REAL NOT NULL DEFAULT 0,
        payment_reference TEXT,
        payment_provider TEXT,
        payment_status TEXT NOT NULL,
        customer_id TEXT,
        invoice_type TEXT NOT NULL DEFAULT 'ticket_simple',
        created_at TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending',
        items_json TEXT NOT NULL,
        synced_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_sales_sync ON sales(company_id, branch_id, sync_status);

      CREATE TABLE IF NOT EXISTS sale_items_local (
        sale_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_price REAL NOT NULL,
        discount REAL NOT NULL DEFAULT 0,
        PRIMARY KEY (sale_id, product_id)
      );
    `);
    database.run("PRAGMA user_version = 1");
  }

  if (ver < 2) {
    const alters = [
      "ALTER TABLE sales ADD COLUMN receipt_customer_snapshot TEXT",
      "ALTER TABLE sales ADD COLUMN receipt_tax_snapshot TEXT",
      "ALTER TABLE sales ADD COLUMN currency_code TEXT",
      "ALTER TABLE sale_items_local ADD COLUMN product_name_snapshot TEXT"
    ];
    for (const sql of alters) {
      try {
        database.run(sql);
      } catch {
        /* columna duplicada en DB existente */
      }
    }
    database.run("PRAGMA user_version = 2");
  }
}

let initChain: Promise<JasiSqlDb> | null = null;

export async function getJasiDatabase(): Promise<JasiSqlDb> {
  if (db) return db;
  if (!initChain) {
    initChain = (async () => {
      const SQL = await getSqlModule();
      const bytes = await loadFile();
      const instance = (bytes ? new SQL.Database(bytes) : new SQL.Database()) as JasiSqlDb;
      applyMigrations(instance);
      db = instance;
      scheduleSqlitePersist();
      return instance;
    })();
  }
  return initChain;
}

let opQueue = Promise.resolve();

/** Serializa todas las operaciones SQLite (un solo writer lógico). */
export function withSqliteDb<T>(fn: (database: JasiSqlDb) => Promise<T>): Promise<T> {
  const next = opQueue.then(() => getJasiDatabase().then(fn));
  opQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}
