import type { Customer } from "@/modules/customers/customerTypes";
import { scheduleSqlitePersist, withSqliteDb } from "@/modules/local-db/jasiSqlite";

export type RemoteCustomerRow = {
  id: string;
  company_id: string;
  store_id: string;
  nombre_completo_o_razon_social: string;
  identificacion_fiscal: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  updated_at?: string | null;
};

function rowToCustomer(r: Omit<RemoteCustomerRow, "company_id" | "store_id" | "updated_at">): Customer {
  return {
    id: r.id,
    nombre_completo_o_razon_social: r.nombre_completo_o_razon_social,
    identificacion_fiscal: r.identificacion_fiscal,
    telefono: r.telefono,
    email: r.email,
    direccion: r.direccion
  };
}

export async function localReplaceBranchCustomers(
  companyId: string,
  storeId: string,
  rows: RemoteCustomerRow[]
) {
  await withSqliteDb(async (db) => {
    const del = db.prepare(
      "DELETE FROM customers WHERE company_id = ? AND store_id = ? AND sync_status = 'synced'"
    );
    del.run([companyId, storeId]);
    del.free();
    const ins = db.prepare(`
      INSERT OR REPLACE INTO customers (id, company_id, store_id, nombre_completo_o_razon_social, identificacion_fiscal, telefono, email, direccion, sync_status, remote_updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
    `);
    for (const r of rows) {
      ins.run([
        r.id,
        companyId,
        storeId,
        r.nombre_completo_o_razon_social,
        r.identificacion_fiscal,
        r.telefono,
        r.email,
        r.direccion,
        r.updated_at ?? null
      ]);
    }
    ins.free();
  });
  scheduleSqlitePersist();
}

export async function localSearchCustomers(
  companyId: string,
  storeId: string,
  search: string,
  limit = 30
): Promise<Customer[]> {
  return withSqliteDb(async (db) => {
    const trimmed = search.trim();
    let stmt;
    let bind: unknown[];
    if (!trimmed) {
      stmt = db.prepare(`
        SELECT id, nombre_completo_o_razon_social, identificacion_fiscal, telefono, email, direccion
        FROM customers WHERE company_id = ? AND store_id = ?
        ORDER BY nombre_completo_o_razon_social COLLATE NOCASE LIMIT ?
      `);
      bind = [companyId, storeId, limit];
    } else {
      const safe = `%${trimmed.replace(/,/g, " ")}%`;
      stmt = db.prepare(`
        SELECT id, nombre_completo_o_razon_social, identificacion_fiscal, telefono, email, direccion
        FROM customers
        WHERE company_id = ? AND store_id = ?
          AND (
            nombre_completo_o_razon_social LIKE ?
            OR telefono LIKE ?
            OR identificacion_fiscal LIKE ?
          )
        ORDER BY nombre_completo_o_razon_social COLLATE NOCASE
        LIMIT ?
      `);
      bind = [companyId, storeId, safe, safe, safe, limit];
    }
    stmt.bind(bind);
    const out: Customer[] = [];
    while (stmt.step()) {
      const r = stmt.getAsObject() as Record<string, unknown>;
      out.push(
        rowToCustomer({
          id: String(r.id),
          nombre_completo_o_razon_social: String(r.nombre_completo_o_razon_social ?? ""),
          identificacion_fiscal: r.identificacion_fiscal != null ? String(r.identificacion_fiscal) : null,
          telefono: r.telefono != null ? String(r.telefono) : null,
          email: r.email != null ? String(r.email) : null,
          direccion: r.direccion != null ? String(r.direccion) : null
        })
      );
    }
    stmt.free();
    return out;
  });
}

export async function localInsertPendingCustomer(row: Omit<RemoteCustomerRow, "updated_at">) {
  await withSqliteDb(async (db) => {
    db.run(
      `INSERT OR REPLACE INTO customers (id, company_id, store_id, nombre_completo_o_razon_social, identificacion_fiscal, telefono, email, direccion, sync_status, remote_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL)`,
      [
        row.id,
        row.company_id,
        row.store_id,
        row.nombre_completo_o_razon_social,
        row.identificacion_fiscal,
        row.telefono,
        row.email,
        row.direccion
      ]
    );
  });
  scheduleSqlitePersist();
}

export async function localMarkCustomerSynced(id: string) {
  await withSqliteDb(async (db) => {
    db.run(`UPDATE customers SET sync_status = 'synced' WHERE id = ?`, [id]);
  });
  scheduleSqlitePersist();
}

export type PendingLocalCustomer = RemoteCustomerRow & { sync_status: string };

export async function localListPendingCustomers(): Promise<PendingLocalCustomer[]> {
  return withSqliteDb(async (db) => {
    const res = db.exec(`SELECT id, company_id, store_id, nombre_completo_o_razon_social, identificacion_fiscal, telefono, email, direccion, sync_status, remote_updated_at FROM customers WHERE sync_status = 'pending'`);
    if (!res[0]) return [];
    const out: PendingLocalCustomer[] = [];
    for (const vals of res[0].values ?? []) {
      if (!Array.isArray(vals)) continue;
      const [id, cid, sid, name, fis, tel, mail, addr, sts, rut] = vals as unknown[];
      out.push({
        id: String(id),
        company_id: String(cid),
        store_id: String(sid),
        nombre_completo_o_razon_social: String(name),
        identificacion_fiscal: fis != null ? String(fis) : null,
        telefono: tel != null ? String(tel) : null,
        email: mail != null ? String(mail) : null,
        direccion: addr != null ? String(addr) : null,
        updated_at: rut != null ? String(rut) : null,
        sync_status: String(sts)
      });
    }
    return out;
  });
}
