import type { CartItem, Product } from "@/modules/pos/types";
import { scheduleSqlitePersist, withSqliteDb } from "@/modules/local-db/jasiSqlite";

export type RemoteProductRow = {
  id: string;
  company_id: string;
  name: string;
  barcode: string;
  sale_price: number;
  stock: number;
  min_stock: number;
  updated_at?: string | null;
};

function rowToProduct(r: RemoteProductRow): Product {
  return {
    id: r.id,
    name: r.name,
    barcode: r.barcode,
    sale_price: Number(r.sale_price),
    stock: Number(r.stock),
    min_stock: Number(r.min_stock)
  };
}

/** Reemplaza el catálogo local de una empresa con el snapshot del servidor (local-first después de pull). */
export async function localReplaceCompanyProducts(companyId: string, rows: RemoteProductRow[]) {
  await withSqliteDb(async (db) => {
    const del = db.prepare("DELETE FROM products WHERE company_id = ?");
    del.run([companyId]);
    del.free();
    const ins = db.prepare(`
      INSERT INTO products (id, company_id, name, barcode, sale_price, stock, min_stock, remote_updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of rows) {
      ins.run([
        r.id,
        companyId,
        r.name,
        r.barcode,
        r.sale_price,
        r.stock,
        r.min_stock,
        r.updated_at ?? null
      ]);
    }
    ins.free();
  });
  scheduleSqlitePersist();
}

/** Upsert puntual tras alta en inventario (sin barrer todo el catálogo). */
export async function localUpsertProduct(row: RemoteProductRow) {
  await withSqliteDb(async (db) => {
    db.run(
      `INSERT OR REPLACE INTO products (id, company_id, name, barcode, sale_price, stock, min_stock, remote_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.company_id,
        row.name,
        row.barcode,
        row.sale_price,
        row.stock,
        row.min_stock,
        row.updated_at ?? null
      ]
    );
  });
  scheduleSqlitePersist();
}

export async function localFindProductByBarcode(companyId: string, barcode: string): Promise<Product | null> {
  return withSqliteDb(async (db) => {
    const stmt = db.prepare(
      `SELECT id, company_id, name, barcode, sale_price, stock, min_stock FROM products
       WHERE company_id = ? AND barcode = ? LIMIT 1`
    );
    stmt.bind([companyId, barcode]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const r = stmt.getAsObject() as Record<string, unknown>;
    stmt.free();
    return rowToProduct({
      id: String(r.id),
      company_id: String(r.company_id),
      name: String(r.name),
      barcode: String(r.barcode),
      sale_price: Number(r.sale_price),
      stock: Number(r.stock),
      min_stock: Number(r.min_stock)
    });
  });
}

export async function localSearchProducts(companyId: string, query: string, limit = 10): Promise<Product[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return withSqliteDb(async (db) => {
    const stmt = db.prepare(
      `SELECT id, company_id, name, barcode, sale_price, stock, min_stock FROM products
       WHERE company_id = ? AND lower(name) LIKE ? LIMIT ?`
    );
    const like = `%${q}%`;
    stmt.bind([companyId, like, limit]);
    const out: Product[] = [];
    while (stmt.step()) {
      const r = stmt.getAsObject() as Record<string, unknown>;
      out.push(
        rowToProduct({
          id: String(r.id),
          company_id: String(r.company_id),
          name: String(r.name),
          barcode: String(r.barcode),
          sale_price: Number(r.sale_price),
          stock: Number(r.stock),
          min_stock: Number(r.min_stock)
        })
      );
    }
    stmt.free();
    return out;
  });
}

/** Aplica descuento de stock optimista en SQLite (se reconcilia con servidor tras sync). */
export async function localApplySaleStockDeduction(items: CartItem[]) {
  await withSqliteDb(async (db) => {
    const stmt = db.prepare(`UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?`);
    try {
      for (const item of items) {
        if (item.productId.startsWith("manual-")) continue;
        stmt.run([item.quantity, item.productId]);
      }
    } finally {
      stmt.free();
    }
  });
  scheduleSqlitePersist();
}
