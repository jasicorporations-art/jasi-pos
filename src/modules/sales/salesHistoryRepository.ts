import { supabase } from "@/lib/supabase";
import { localGetSaleDetailForReprint, localListSalesForHistory } from "@/modules/local-db/localSaleRepo";
import { syncManager } from "@/modules/sync/syncManager";
import type { SaleHistoryRow, StoredSaleDetail } from "@/modules/sales/salesHistoryTypes";

export type SalesHistoryFilters = {
  /** yyyy-mm-dd (inicio día local). */
  dateFrom?: string | null;
  dateTo?: string | null;
  /** Búsqueda rápida por ID / fragmento UUID (sin importar guiones). */
  invoiceIdQuery?: string;
  clienteQuery?: string;
  cajeroQuery?: string;
};

function normalizeUuidQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/-/g, "").replace(/\s+/g, "");
}

function labelFromReceiptSnapshot(raw: string | null | undefined): string | null {
  if (!raw || !String(raw).trim()) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const nombre =
      (typeof o.nombre === "string" && o.nombre.trim()) ||
      (typeof o.nombre_completo_o_razon_social === "string" && o.nombre_completo_o_razon_social.trim()) ||
      "";
    return nombre.length > 0 ? nombre : null;
  } catch {
    return null;
  }
}

function startOfDayLocal(ymd: string): Date {
  const parts = ymd.split("-").map(Number);
  const [y, m, d] = parts;
  const dt = new Date(y!, m! - 1, d!);
  dt.setHours(0, 0, 0, 0);
  return dt;
}

function endOfDayLocalFromYmd(ymd: string): Date {
  const dt = startOfDayLocal(ymd);
  dt.setHours(23, 59, 59, 999);
  return dt;
}

function appliesFilters(row: SaleHistoryRow, f: SalesHistoryFilters): boolean {
  const iq = normalizeUuidQuery(f.invoiceIdQuery ?? "");
  if (iq) {
    const idCmp = row.id.replace(/-/g, "").toLowerCase();
    if (!idCmp.includes(iq)) return false;
  }

  const cq = (f.clienteQuery ?? "").trim().toLowerCase();
  if (cq) {
    const label = (row.customerLabel ?? "").toLowerCase();
    const custId = (row.customerId ?? "").toLowerCase();
    if (!label.includes(cq) && !custId.includes(cq)) return false;
  }

  const kq = normalizeUuidQuery(f.cajeroQuery ?? "");
  if (kq) {
    const cashierCmp = row.cashierId.replace(/-/g, "").toLowerCase();
    if (!cashierCmp.includes(kq)) return false;
  }

  const fromStr = typeof f.dateFrom === "string" ? f.dateFrom.trim() : "";
  if (fromStr) {
    const t = new Date(row.createdAt).getTime();
    if (t < startOfDayLocal(fromStr).getTime()) return false;
  }

  const toStr = typeof f.dateTo === "string" ? f.dateTo.trim() : "";
  if (toStr) {
    const t = new Date(row.createdAt).getTime();
    if (t > endOfDayLocalFromYmd(toStr).getTime()) return false;
  }

  return true;
}

async function fetchRemoteSaleHistorySnapshot(
  companyId: string,
  branchId: string,
  limit: number
): Promise<SaleHistoryRow[]> {
  if (!syncManager.isOnline()) return [];

  const selExt =
    "id,total,created_at,payment_method,invoice_type,cashier_id,customer_id,currency_code,receipt_customer_snapshot";
  const selLegacy = "id,total,created_at,payment_method,invoice_type,cashier_id,customer_id";

  const run = async (cols: string) =>
    supabase.from("sales").select(cols).eq("company_id", companyId).eq("branch_id", branchId).order("created_at", { ascending: false }).limit(limit);

  let { data, error } = await run(selExt);
  const blob = error ? `${error.message} ${(error as { details?: string }).details ?? ""}` : "";
  const needsLegacy =
    error && /column|does not exist|42703|PGRST204|receipt_|currency_code|schema cache/i.test(blob);

  if (needsLegacy) {
    const sec = await run(selLegacy);
    data = sec.data;
    error = sec.error;
  }

  if (error || !Array.isArray(data)) return [];

  type Row = Record<string, unknown>;
  const out: SaleHistoryRow[] = [];
  for (const raw of data as unknown as Row[]) {
    const invoiceTypeRaw = raw.invoice_type;
    const invoiceType =
      invoiceTypeRaw === "factura_fiscal" ? ("factura_fiscal" as const) : ("ticket_simple" as const);

    let snapJson: string | null = null;
    const cs = raw.receipt_customer_snapshot;
    if (cs == null) snapJson = null;
    else if (typeof cs === "string") snapJson = cs;
    else snapJson = JSON.stringify(cs);

    out.push({
      id: String(raw.id),
      total: Number(raw.total),
      createdAt: String(raw.created_at),
      paymentMethod: String(raw.payment_method),
      invoiceType,
      cashierId: String(raw.cashier_id),
      customerId: raw.customer_id != null ? String(raw.customer_id) : null,
      customerLabel: snapJson ? labelFromReceiptSnapshot(snapJson) : null,
      currencyCode: raw.currency_code != null ? String(raw.currency_code) : null,
      source: "supabase"
    });
  }
  return out;
}

/**
 * Lista ventas de la sucursal: fusión SQLite (dispositivo) + Supabase cuando hay red.
 * Los filtros se aplican en cliente (volúmenes típicos de caja son manejables).
 */
export async function fetchSalesHistoryRows(
  companyId: string,
  branchId: string,
  filters: SalesHistoryFilters
): Promise<SaleHistoryRow[]> {
  const localRaw = await localListSalesForHistory(companyId, branchId, 600);
  const localRows: SaleHistoryRow[] = localRaw.map((r) => ({
    id: r.id,
    total: r.total,
    createdAt: r.created_at,
    paymentMethod: r.payment_method,
    invoiceType: r.invoice_type === "factura_fiscal" ? "factura_fiscal" : "ticket_simple",
    cashierId: r.cashier_id,
    customerId: r.customer_id,
    customerLabel: labelFromReceiptSnapshot(r.receipt_customer_snapshot),
    currencyCode: r.currency_code,
    source: "sqlite"
  }));

  const remoteRows = await fetchRemoteSaleHistorySnapshot(companyId, branchId, 600);

  const merged = new Map<string, SaleHistoryRow>();
  for (const r of remoteRows) merged.set(r.id, r);
  for (const r of localRows) merged.set(r.id, r);

  const sorted = [...merged.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return sorted.filter((row) => appliesFilters(row, filters));
}

type RemoteLineRow = {
  quantity: unknown;
  unit_price: unknown;
  discount?: unknown | null;
  product_name_snapshot?: unknown | null;
  products?: { name?: unknown } | null | { name?: unknown }[];
};

async function fetchRemoteStoredSaleDetail(
  saleId: string,
  companyId: string,
  branchId: string
): Promise<StoredSaleDetail | null> {
  const selCore =
    "id,branch_id,company_id,total,payment_method,invoice_type,cashier_id,receipt_customer_snapshot,receipt_tax_snapshot,currency_code,created_at,customer_id";
  let saleRes = await supabase
    .from("sales")
    .select(selCore)
    .eq("id", saleId)
    .eq("company_id", companyId)
    .eq("branch_id", branchId)
    .maybeSingle();

  const blobErr = saleRes.error
    ? `${saleRes.error.message} ${(saleRes.error as { details?: string }).details ?? ""}`
    : "";
  if (
    saleRes.error &&
    /column|does not exist|42703|PGRST204|receipt_|currency_code|schema cache/i.test(blobErr)
  ) {
    saleRes = await supabase
      .from("sales")
      .select("id,branch_id,company_id,total,payment_method,invoice_type,cashier_id,created_at,customer_id")
      .eq("id", saleId)
      .eq("company_id", companyId)
      .eq("branch_id", branchId)
      .maybeSingle();
  }

  const saleRow = saleRes.data as Record<string, unknown> | null;
  const saleErr = saleRes.error;
  if (saleErr || !saleRow) return null;

  const rowCompanyId = saleRow.company_id != null ? String(saleRow.company_id) : null;
  const rowBranchId = saleRow.branch_id != null ? String(saleRow.branch_id) : null;

  const itemsSel = "quantity,unit_price,discount,product_name_snapshot,product_id,products(name)";
  const itemsLegacy = "quantity,unit_price,discount,product_id";

  const primaryLines = await supabase.from("sale_items").select(itemsSel).eq("sale_id", saleId);
  const lineBlobErr = primaryLines.error
    ? `${primaryLines.error.message} ${(primaryLines.error as { details?: string }).details ?? ""}`
    : "";
  const legacyLineErr =
    primaryLines.error &&
    /column|does not exist|42703|PGRST204|product_name_snapshot|products|schema cache/i.test(lineBlobErr);

  const linesPayload = legacyLineErr
    ? await supabase.from("sale_items").select(itemsLegacy).eq("sale_id", saleId)
    : primaryLines;

  if (linesPayload.error || !Array.isArray(linesPayload.data)) return null;

  const rawLineRows = linesPayload.data as unknown as RemoteLineRow[];

  /** Nombres fallback desde catálogo si no existe snapshot (ventas muy antiguas). */
  const productIds = [
    ...new Set(
      rawLineRows.map((x) => (x as RemoteLineRow & { product_id?: unknown }).product_id).filter((pid): pid is string => typeof pid === "string" && pid.length > 2)
    )
  ];
  const namesById = new Map<string, string>();
  if (productIds.length > 0) {
    const { data: prows } = await supabase.from("products").select("id,name").in("id", productIds.slice(0, 200));
    if (Array.isArray(prows)) {
      for (const p of prows as Array<{ id: unknown; name: unknown }>) {
        namesById.set(String(p.id), typeof p.name === "string" ? p.name : "Ítem");
      }
    }
  }

  const saleItems: StoredSaleDetail["saleItems"] = rawLineRows.map((line) => {
    const qty = typeof line.quantity === "number" ? line.quantity : Number(line.quantity);
    const unit = typeof line.unit_price === "number" ? line.unit_price : Number(line.unit_price);
    const disc =
      line.discount == null
        ? 0
        : typeof line.discount === "number"
          ? line.discount
          : Number(line.discount);

    let snap = line.product_name_snapshot != null ? String(line.product_name_snapshot) : null;
    if (!snap?.trim()) snap = null;

    let fb: string | null = null;
    const emb = line.products;
    if (emb && !Array.isArray(emb)) {
      fb = typeof emb.name === "string" ? emb.name : null;
    } else if (Array.isArray(emb) && emb[0] && typeof emb[0].name === "string") {
      fb = emb[0].name;
    }

    return {
      quantity: qty,
      unitPrice: unit,
      discount: disc,
      snapshotName: snap,
      fallbackProductName: fb ?? null
    };
  });

  for (let i = 0; i < saleItems.length; i++) {
    const row = rawLineRows[i] as { product_id?: unknown };
    const pid = typeof row.product_id === "string" ? row.product_id : null;
    const it = saleItems[i];
    if (it && !it.snapshotName && !it.fallbackProductName && pid) it.fallbackProductName = namesById.get(pid) ?? null;
  }

  return {
    saleId: String(saleRow.id),
    branchId: rowBranchId,
    companyId: rowCompanyId,
    total: Number(saleRow.total),
    paymentMethod: String(saleRow.payment_method),
    invoiceType: saleRow.invoice_type === "factura_fiscal" ? "factura_fiscal" : "ticket_simple",
    cashierId: String(saleRow.cashier_id),
    receiptCustomerSnapshot: saleRow.receipt_customer_snapshot ?? null,
    receiptTaxSnapshot: saleRow.receipt_tax_snapshot ?? null,
    currencyCode: saleRow.currency_code != null ? String(saleRow.currency_code) : null,
    createdAt: String(saleRow.created_at),
    saleItems,
    source: "supabase"
  };
}

/** Detalle histórico para reimpresión: primero SQLite, luego Supabase. */
export async function fetchStoredSaleDetailForReprint(
  saleId: string,
  companyId: string,
  branchId: string
): Promise<StoredSaleDetail | null> {
  const trimmed = saleId.trim();
  if (!trimmed) return null;

  const local = await localGetSaleDetailForReprint(trimmed, companyId, branchId);
  if (local) return local;

  if (!syncManager.isOnline()) return null;

  return fetchRemoteStoredSaleDetail(trimmed, companyId, branchId);
}
