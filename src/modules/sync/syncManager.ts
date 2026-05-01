import { supabase } from "@/lib/supabase";
import { posRepository } from "@/modules/pos/posRepository";
import { ProcessPaymentResult } from "@/modules/payments/PaymentService";
import { logAuditEvent } from "@/modules/audit/auditService";
import { getJasiDatabase } from "@/modules/local-db/jasiSqlite";
import { localReplaceCompanyProducts, type RemoteProductRow } from "@/modules/local-db/localProductRepo";
import {
  localListPendingCustomers,
  localMarkCustomerSynced,
  localReplaceBranchCustomers,
  type RemoteCustomerRow
} from "@/modules/local-db/localCustomerRepo";
import { localListPendingSalesForBranch, localMarkSaleSynced } from "@/modules/local-db/localSaleRepo";

/**
 * Sincronización local-first (SQLite ⇄ Supabase):
 * - Catálogo: pull de `products` y `customers` → tablas locales (POS lee solo SQLite).
 * - Ventas POS: siempre se escriben en SQLite con UUID local; push a `sales`/`sale_items` en segundo plano.
 * - Las ventas históricas solo en servidor siguen consultándose desde Supabase en reportes (p. ej. Cobrado Hoy).
 */

type OnlineListener = (online: boolean) => void;

let networkOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
const onlineListeners = new Set<OnlineListener>();
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let intervalId: ReturnType<typeof setInterval> | null = null;
let scope: { companyId: string; branchId: string } | null = null;
let outboundChain: Promise<void> = Promise.resolve();

function notifyOnline() {
  onlineListeners.forEach((cb) => {
    try {
      cb(networkOnline);
    } catch {
      /* ignore */
    }
  });
}

function enqueueOutbound(run: () => Promise<void>): Promise<void> {
  const next = outboundChain.then(() => run());
  outboundChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function schedulePushSoon() {
  if (!isNetworkAvailable()) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void flushOutboundQueue();
  }, 400);
}

async function flushOutboundQueue() {
  if (!isNetworkAvailable()) return;
  await enqueueOutbound(async () => {
    await pushPendingCustomers();
    if (scope) {
      await pushPendingSales(scope.companyId, scope.branchId);
    }
  });
}

function ensureWindowListeners() {
  if (typeof window === "undefined") return;
  window.addEventListener("online", () => {
    networkOnline = true;
    notifyOnline();
    void flushOutboundQueue();
    if (scope) {
      void fullPull(scope.companyId, scope.branchId);
    }
  });
  window.addEventListener("offline", () => {
    networkOnline = false;
    notifyOnline();
  });
}

ensureWindowListeners();

/** Una sola fuente de verdad: eventos online/offline + estado del navegador. */
function isNetworkAvailable(): boolean {
  return (
    networkOnline && (typeof navigator === "undefined" || navigator.onLine === true)
  );
}

async function fetchCatalogRows(companyId: string): Promise<RemoteProductRow[]> {
  const { data, error } = await supabase
    .from("products")
    .select("id,company_id,name,barcode,sale_price,stock,min_stock,updated_at")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(8000);

  if (error || !data) return [];

  return (data as RemoteProductRow[]).map((r) => ({
    ...r,
    sale_price: Number(r.sale_price),
    stock: Number(r.stock),
    min_stock: Number(r.min_stock)
  }));
}

async function fetchCustomerRows(companyId: string, branchId: string): Promise<RemoteCustomerRow[]> {
  const { data, error } = await supabase
    .from("customers")
    .select(
      "id,company_id,store_id,nombre_completo_o_razon_social,identificacion_fiscal,telefono,email,direccion,updated_at"
    )
    .eq("company_id", companyId)
    .eq("store_id", branchId)
    .order("updated_at", { ascending: false })
    .limit(5000);

  if (error || !data) return [];
  return data as RemoteCustomerRow[];
}

async function pushPendingCustomers() {
  const pending = await localListPendingCustomers();
  if (pending.length === 0) return;
  const { data: sess } = await supabase.auth.getSession();
  const createdBy = sess?.session?.user?.id ?? null;

  for (const c of pending) {
    const { error } = await supabase.from("customers").insert({
      id: c.id,
      company_id: c.company_id,
      store_id: c.store_id,
      nombre_completo_o_razon_social: c.nombre_completo_o_razon_social,
      identificacion_fiscal: c.identificacion_fiscal,
      telefono: c.telefono,
      email: c.email,
      direccion: c.direccion,
      created_by: createdBy
    });
    if (!error) {
      await localMarkCustomerSynced(c.id);
    }
  }
}

async function pushPendingSales(companyId: string, branchId: string) {
  const pending = await localListPendingSalesForBranch(companyId, branchId);
  if (pending.length === 0) return;

  for (const sale of pending) {
    try {
      const cashAmt =
        sale.cashAmount ?? (sale.paymentMethod === "cash" ? sale.total : 0);
      const cardAmt =
        sale.cardAmount ?? (sale.paymentMethod === "card" ? sale.total : 0);
      const paymentResult: ProcessPaymentResult = {
        provider: (sale.paymentProvider as "manual" | "stripe" | "paypal") ?? "manual",
        status: (sale.paymentStatus as "manual_confirmed" | "approved") ?? "manual_confirmed",
        reference: sale.paymentReference ?? undefined
      };

      await posRepository.createSaleWithId(
        sale.id,
        sale.companyId,
        sale.branchId,
        sale.cashierId,
        sale.items,
        sale.paymentMethod,
        cashAmt,
        cardAmt,
        paymentResult,
        sale.customerId ?? null,
        sale.invoiceType ?? "ticket_simple",
        {
          currencyCode: sale.currencyCode ?? null,
          receiptCustomerSnapshot: sale.receiptCustomerSnapshot ?? null,
          receiptTaxSnapshot: sale.receiptTaxSnapshot ?? null
        }
      );

      await localMarkSaleSynced(sale.id);

      await localReplaceCompanyProducts(companyId, await fetchCatalogRows(companyId));

      void logAuditEvent({
        actorUserId: sale.cashierId,
        action: "pos.sync.pending_sale_synced",
        entityType: "sale",
        entityId: sale.id,
        companyId: sale.companyId,
        branchId: sale.branchId,
        metadata: {
          synced_from_sqlite_pending: sale.id,
          total: sale.total,
          payment_method: sale.paymentMethod
        }
      });
    } catch {
      /* reintentar después */
    }
  }
}

async function fullPull(companyId: string, branchId: string) {
  if (!isNetworkAvailable()) return;
  const [products, customers] = await Promise.all([
    fetchCatalogRows(companyId),
    fetchCustomerRows(companyId, branchId)
  ]);
  await localReplaceCompanyProducts(companyId, products);
  await localReplaceBranchCustomers(companyId, branchId, customers);
}

/** API unificada de sincronización local-first ⇄ Supabase. */
export const syncManager = {
  isOnline: () => isNetworkAvailable(),

  subscribeOnline(cb: OnlineListener): () => void {
    onlineListeners.add(cb);
    cb(isNetworkAvailable());
    return () => onlineListeners.delete(cb);
  },

  async boot(): Promise<void> {
    await getJasiDatabase();
  },

  setScope(companyId: string | null, branchId: string | null) {
    if (!companyId || !branchId) {
      scope = null;
      return;
    }
    scope = { companyId, branchId };
  },

  /** Arranca pull periódico y escucha cambios de red. Llama cuando la app está montada. */
  start(companyId: string, branchId: string) {
    this.setScope(companyId, branchId);
    if (intervalId) clearInterval(intervalId);
    if (isNetworkAvailable()) {
      void fullPull(companyId, branchId);
      schedulePushSoon();
    }
    intervalId = setInterval(() => {
      if (isNetworkAvailable() && scope) {
        void fullPull(scope.companyId, scope.branchId);
        schedulePushSoon();
      }
    }, 60_000);
  },

  stop() {
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
    scope = null;
  },

  requestPushSoon: schedulePushSoon,

  async pullProducts(companyId: string) {
    if (!isNetworkAvailable()) return;
    const rows = await fetchCatalogRows(companyId);
    await localReplaceCompanyProducts(companyId, rows);
  },

  async pullCustomers(companyId: string, branchId: string) {
    if (!isNetworkAvailable()) return;
    const rows = await fetchCustomerRows(companyId, branchId);
    await localReplaceBranchCustomers(companyId, branchId, rows);
  },

  flushOutboundQueue,

  pushPendingCustomers,

  async syncPendingSales(companyId: string, branchId: string) {
    if (!isNetworkAvailable()) return;
    await enqueueOutbound(async () => {
      await pushPendingCustomers();
      await pushPendingSales(companyId, branchId);
    });
  }
};
