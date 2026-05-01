import { PendingSale } from "@/modules/pos/types";
import { scheduleSqlitePersist, withSqliteDb } from "@/modules/local-db/jasiSqlite";
import type { StoredSaleDetail } from "@/modules/sales/salesHistoryTypes";

export async function localInsertPendingSale(pending: PendingSale) {
  await withSqliteDb(async (db) => {
    db.run(`DELETE FROM sale_items_local WHERE sale_id = ?`, [pending.id]);
    db.run(`DELETE FROM sales WHERE id = ?`, [pending.id]);

    db.run(
      `INSERT INTO sales (
        id, company_id, branch_id, cashier_id, total, payment_method, cash_amount, card_amount,
        payment_reference, payment_provider, payment_status, customer_id, invoice_type,
        created_at, sync_status, items_json,
        receipt_customer_snapshot, receipt_tax_snapshot, currency_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      [
        pending.id,
        pending.companyId,
        pending.branchId,
        pending.cashierId,
        pending.total,
        pending.paymentMethod,
        pending.cashAmount ?? (pending.paymentMethod === "cash" ? pending.total : 0),
        pending.cardAmount ?? (pending.paymentMethod === "card" ? pending.total : 0),
        pending.paymentReference ?? null,
        pending.paymentProvider ?? "manual",
        pending.paymentStatus ?? "manual_confirmed",
        pending.customerId ?? null,
        pending.invoiceType ?? "ticket_simple",
        pending.createdAt,
        JSON.stringify(pending.items),
        pending.receiptCustomerSnapshot ? JSON.stringify(pending.receiptCustomerSnapshot) : null,
        pending.receiptTaxSnapshot ? JSON.stringify(pending.receiptTaxSnapshot) : null,
        pending.currencyCode ?? null
      ]
    );

    const insLine = db.prepare(`
      INSERT OR REPLACE INTO sale_items_local (
        sale_id, product_id, quantity, unit_price, discount, product_name_snapshot
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    try {
      for (const item of pending.items) {
        insLine.run([
          pending.id,
          item.productId,
          item.quantity,
          item.unitPrice,
          item.discount,
          item.name ?? "Ítem"
        ]);
      }
    } finally {
      insLine.free();
    }
  });
  scheduleSqlitePersist();
}

export async function localMarkSaleSynced(id: string) {
  await withSqliteDb(async (db) => {
    const now = new Date().toISOString();
    db.run(`UPDATE sales SET sync_status = 'synced', synced_at = ? WHERE id = ?`, [now, id]);
  });
  scheduleSqlitePersist();
}

export type LocalPendingSale = PendingSale;

export async function localListPendingSalesForBranch(
  companyId: string,
  branchId: string
): Promise<PendingSale[]> {
  return withSqliteDb(async (db) => {
    const stmt = db.prepare(`
      SELECT id, company_id, branch_id, cashier_id, total, payment_method, cash_amount, card_amount,
             payment_reference, payment_provider, payment_status, customer_id, invoice_type, created_at,
             items_json, receipt_customer_snapshot, receipt_tax_snapshot, currency_code
      FROM sales
      WHERE company_id = ? AND branch_id = ? AND sync_status = 'pending'
      ORDER BY created_at ASC
    `);
    stmt.bind([companyId, branchId]);
    const out: PendingSale[] = [];
    while (stmt.step()) {
      const r = stmt.getAsObject() as Record<string, unknown>;
      let items = [] as PendingSale["items"];
      try {
        items = JSON.parse(String(r.items_json ?? "[]")) as PendingSale["items"];
      } catch {
        items = [];
      }
      let receiptCustomerSnapshot: PendingSale["receiptCustomerSnapshot"];
      try {
        const rawCs = r.receipt_customer_snapshot;
        receiptCustomerSnapshot =
          typeof rawCs === "string" && rawCs.trim() ? (JSON.parse(rawCs) as PendingSale["receiptCustomerSnapshot"]) : null;
      } catch {
        receiptCustomerSnapshot = null;
      }
      let receiptTaxSnapshot: PendingSale["receiptTaxSnapshot"];
      try {
        const rawTs = r.receipt_tax_snapshot;
        receiptTaxSnapshot =
          typeof rawTs === "string" && rawTs.trim()
            ? (JSON.parse(rawTs) as PendingSale["receiptTaxSnapshot"])
            : null;
      } catch {
        receiptTaxSnapshot = null;
      }
      out.push({
        id: String(r.id),
        companyId: String(r.company_id),
        branchId: String(r.branch_id),
        cashierId: String(r.cashier_id),
        createdAt: String(r.created_at),
        total: Number(r.total),
        paymentMethod: r.payment_method as PendingSale["paymentMethod"],
        cashAmount: r.cash_amount != null ? Number(r.cash_amount) : undefined,
        cardAmount: r.card_amount != null ? Number(r.card_amount) : undefined,
        paymentReference:
          r.payment_reference != null ? (r.payment_reference as string | null) : undefined,
        paymentProvider: r.payment_provider != null ? String(r.payment_provider) : undefined,
        paymentStatus: r.payment_status != null ? String(r.payment_status) : undefined,
        customerId: r.customer_id != null ? String(r.customer_id) : null,
        invoiceType:
          r.invoice_type === "factura_fiscal" ? "factura_fiscal" : ("ticket_simple" as const),
        receiptCustomerSnapshot: receiptCustomerSnapshot ?? null,
        receiptTaxSnapshot: receiptTaxSnapshot ?? null,
        currencyCode:
          r.currency_code != null && String(r.currency_code).trim() !== "" ? String(r.currency_code) : null,
        items
      });
    }
    stmt.free();
    return out;
  });
}

export async function localListSalesForHistory(
  companyId: string,
  branchId: string,
  limit = 300
): Promise<
  Array<{
    id: string;
    total: number;
    created_at: string;
    payment_method: string;
    invoice_type: string;
    cashier_id: string;
    customer_id: string | null;
    currency_code: string | null;
    receipt_customer_snapshot: string | null;
  }>
> {
  return withSqliteDb(async (db) => {
    const stmt = db.prepare(`
      SELECT id, total, created_at, payment_method, invoice_type, cashier_id, customer_id,
             currency_code, receipt_customer_snapshot
      FROM sales
      WHERE company_id = ? AND branch_id = ?
      ORDER BY datetime(created_at) DESC
      LIMIT ?
    `);
    stmt.bind([companyId, branchId, limit]);
    const rows: Array<{
      id: string;
      total: number;
      created_at: string;
      payment_method: string;
      invoice_type: string;
      cashier_id: string;
      customer_id: string | null;
      currency_code: string | null;
      receipt_customer_snapshot: string | null;
    }> = [];
    while (stmt.step()) {
      const r = stmt.getAsObject() as Record<string, unknown>;
      rows.push({
        id: String(r.id),
        total: Number(r.total),
        created_at: String(r.created_at),
        payment_method: String(r.payment_method),
        invoice_type: r.invoice_type === "factura_fiscal" ? "factura_fiscal" : "ticket_simple",
        cashier_id: String(r.cashier_id),
        customer_id: r.customer_id != null ? String(r.customer_id) : null,
        currency_code: r.currency_code != null ? String(r.currency_code) : null,
        receipt_customer_snapshot:
          r.receipt_customer_snapshot != null ? String(r.receipt_customer_snapshot) : null
      });
    }
    stmt.free();
    return rows;
  });
}

export async function localGetSaleDetailForReprint(
  saleId: string,
  companyId: string,
  branchId: string
): Promise<StoredSaleDetail | null> {
  return withSqliteDb(async (db) => {
    const sh = db.prepare(`
      SELECT id, branch_id, company_id, total, payment_method, invoice_type, cashier_id,
             receipt_customer_snapshot, receipt_tax_snapshot, currency_code, created_at
      FROM sales WHERE id = ? AND company_id = ? AND branch_id = ?
    `);
    sh.bind([saleId, companyId, branchId]);
    if (!sh.step()) {
      sh.free();
      return null;
    }
    const s = sh.getAsObject() as Record<string, unknown>;
    sh.free();

    const li = db.prepare(`
      SELECT sil.quantity, sil.unit_price, sil.discount, sil.product_name_snapshot, p.name as fallback_name
      FROM sale_items_local sil
      LEFT JOIN products p ON p.id = sil.product_id AND p.company_id = ?
      WHERE sil.sale_id = ?
    `);
    li.bind([companyId, saleId]);
    const saleItems: StoredSaleDetail["saleItems"] = [];
    while (li.step()) {
      const r = li.getAsObject() as Record<string, unknown>;
      saleItems.push({
        quantity: Number(r.quantity),
        unitPrice: Number(r.unit_price),
        discount: r.discount != null ? Number(r.discount) : 0,
        snapshotName: r.product_name_snapshot != null ? String(r.product_name_snapshot) : null,
        fallbackProductName: r.fallback_name != null ? String(r.fallback_name) : null
      });
    }
    li.free();

    let receiptCustomerSnapshot: unknown = null;
    try {
      const cs = s.receipt_customer_snapshot;
      if (typeof cs === "string" && cs.trim()) receiptCustomerSnapshot = JSON.parse(cs);
    } catch {
      receiptCustomerSnapshot = null;
    }
    let receiptTaxSnapshot: unknown = null;
    try {
      const ts = s.receipt_tax_snapshot;
      if (typeof ts === "string" && ts.trim()) receiptTaxSnapshot = JSON.parse(ts);
    } catch {
      receiptTaxSnapshot = null;
    }

    return {
      saleId: String(s.id),
      branchId: String(s.branch_id),
      companyId: String(s.company_id),
      total: Number(s.total),
      paymentMethod: String(s.payment_method),
      invoiceType: s.invoice_type === "factura_fiscal" ? "factura_fiscal" : "ticket_simple",
      cashierId: String(s.cashier_id),
      receiptCustomerSnapshot,
      receiptTaxSnapshot,
      currencyCode: s.currency_code != null ? String(s.currency_code) : null,
      createdAt: String(s.created_at),
      saleItems,
      source: "sqlite"
    };
  });
}
