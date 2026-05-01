import type { PendingSale } from "@/modules/pos/types";
import { getJasiDatabase } from "@/modules/local-db/jasiSqlite";
import { localInsertPendingSale } from "@/modules/local-db/localSaleRepo";

const SALES_KEY = "pos_pending_sales";
const PRODUCTS_KEY = "pos_products_cache";
let migrated = false;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Migra ventas pendientes desde localStorage (cola vieja) a SQLite una sola vez. */
export async function migrateLegacyLocalStorageSalesOnce(): Promise<void> {
  if (migrated) return;
  migrated = true;
  await getJasiDatabase();
  const raw = localStorage.getItem(SALES_KEY);
  if (!raw) return;
  let legacy: PendingSale[] = [];
  try {
    legacy = JSON.parse(raw) as PendingSale[];
  } catch {
    legacy = [];
  }
  if (!Array.isArray(legacy) || legacy.length === 0) return;

  for (const sale of legacy) {
    try {
      let id = typeof sale.id === "string" ? sale.id : "";
      if (id.startsWith("local-")) id = id.slice("local-".length);
      if (!UUID_RE.test(id)) continue;
      await localInsertPendingSale({ ...sale, id });
    } catch {
      /* omitir registros ilegibles */
    }
  }
  localStorage.removeItem(SALES_KEY);
  localStorage.removeItem(PRODUCTS_KEY);
}
