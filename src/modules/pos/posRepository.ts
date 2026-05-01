import { supabase } from "@/lib/supabase";
import { CartItem, Product, type ReceiptCustomerSnapshot, type ReceiptTaxSnapshotLine } from "@/modules/pos/types";
import { ProcessPaymentResult } from "@/modules/payments/PaymentService";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sanitizeCustomerId(customerId?: string | null): string | null {
  const v = typeof customerId === "string" ? customerId.trim() : "";
  if (!v || !UUID_REGEX.test(v)) return null;
  return v;
}

/** Manual cart lines use fake ids (`manual-*`); Postgres needs real rows in `products` for FK on `sale_items`. */
async function materializeManualLineProducts(companyId: string, items: CartItem[]): Promise<CartItem[]> {
  const out: CartItem[] = [];

  for (const item of items) {
    if (!item.productId.startsWith("manual-")) {
      out.push(item);
      continue;
    }

    const uniqueBarcode =
      item.barcode && item.barcode.length >= 4
        ? `${item.barcode}-M-${crypto.randomUUID().slice(0, 12)}`
        : `MANUAL-${Date.now()}-${crypto.randomUUID().slice(0, 10)}`;

    const { data, error } = await supabase
      .from("products")
      .insert([
        {
          company_id: companyId,
          name: item.name,
          barcode: uniqueBarcode,
          sale_price: item.unitPrice,
          cost_price: 0,
          stock: Math.max(item.stock, item.quantity, 999),
          min_stock: 0,
          is_active: true
        }
      ])
      .select("id")
      .single();

    if (error || !data?.id) {
      throw error ?? new Error("No se pudo registrar el producto manual");
    }

    out.push({ ...item, productId: data.id as string });
  }

  return out;
}

async function insertSalePayloads(
  saleId: string,
  payloadFull: Record<string, unknown>,
  payloadPaymentsOnly: Record<string, unknown>,
  payloadCore: Record<string, unknown>,
  resolvedItems: CartItem[]
) {
  let lastError: unknown = null;

  for (const row of [
    { ...payloadFull, id: saleId },
    { ...payloadPaymentsOnly, id: saleId },
    { ...payloadCore, id: saleId }
  ]) {
    const ins = await supabase.from("sales").insert([row]).select("id").single();
    if (!ins.error && ins.data?.id) {
      const saleItems = resolvedItems.map((item) => ({
        sale_id: saleId,
        product_id: item.productId,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        discount: item.discount,
        product_name_snapshot: (item.name ?? "Ítem").trim() || "Ítem"
      }));

      const { error: itemsError } = await supabase.from("sale_items").insert(saleItems);
      if (itemsError) throw itemsError;
      return saleId;
    }
    lastError = ins.error ?? lastError;
  }

  const detail =
    lastError && typeof lastError === "object" && lastError !== null && "message" in lastError
      ? String((lastError as { message?: string }).message)
      : undefined;
  throw new Error(detail ? `No se pudo crear la venta (${detail})` : "No se pudo crear la venta");
}

export const posRepository = {
  async findProductByBarcode(companyId: string, barcode: string): Promise<Product | null> {
    const { data, error } = await supabase
      .from("products")
      .select("id,name,barcode,sale_price,stock,min_stock")
      .eq("company_id", companyId)
      .eq("barcode", barcode)
      .maybeSingle();
    if (error) return null;
    return data as Product;
  },

  async searchProducts(companyId: string, query: string): Promise<Product[]> {
    const { data, error } = await supabase
      .from("products")
      .select("id,name,barcode,sale_price,stock,min_stock")
      .eq("company_id", companyId)
      .ilike("name", `%${query}%`)
      .limit(10);
    if (error || !data) return [];
    return data as Product[];
  },

  async createSaleWithId(
    saleId: string,
    companyId: string,
    branchId: string,
    cashierId: string,
    items: CartItem[],
    paymentMethod: "cash" | "card" | "mixed",
    cashAmount: number,
    cardAmount: number,
    paymentResult: ProcessPaymentResult,
    customerId?: string | null,
    invoiceType: "ticket_simple" | "factura_fiscal" = "ticket_simple",
    receiptExtras?: {
      currencyCode?: string | null;
      receiptCustomerSnapshot?: ReceiptCustomerSnapshot | null;
      receiptTaxSnapshot?: ReceiptTaxSnapshotLine[] | null;
    }
  ) {
    if (!UUID_REGEX.test(saleId.trim())) {
      throw new Error("El id de venta debe ser un UUID válido (generado en el dispositivo).");
    }
    const resolvedItems = await materializeManualLineProducts(companyId, items);
    const total = resolvedItems.reduce(
      (acc, item) => acc + (item.unitPrice - item.discount) * item.quantity,
      0
    );
    const fkCustomerId = sanitizeCustomerId(customerId);

    const curr =
      receiptExtras?.currencyCode && String(receiptExtras.currencyCode).trim().length > 0
        ? String(receiptExtras.currencyCode).trim().slice(0, 3).toUpperCase()
        : null;

    const payloadFull = {
      company_id: companyId,
      branch_id: branchId,
      cashier_id: cashierId,
      total,
      payment_method: paymentMethod,
      cash_amount: cashAmount,
      card_amount: cardAmount,
      payment_reference: paymentResult.reference ?? null,
      payment_provider: paymentResult.provider,
      payment_status: paymentResult.status,
      customer_id: fkCustomerId,
      invoice_type: invoiceType,
      currency_code: curr,
      receipt_customer_snapshot: receiptExtras?.receiptCustomerSnapshot ?? null,
      receipt_tax_snapshot: receiptExtras?.receiptTaxSnapshot ?? null
    };

    const payloadPaymentsOnly = {
      company_id: companyId,
      branch_id: branchId,
      cashier_id: cashierId,
      total,
      payment_method: paymentMethod,
      cash_amount: cashAmount,
      card_amount: cardAmount,
      payment_reference: paymentResult.reference ?? null,
      payment_provider: paymentResult.provider,
      payment_status: paymentResult.status,
      currency_code: curr,
      receipt_customer_snapshot: receiptExtras?.receiptCustomerSnapshot ?? null,
      receipt_tax_snapshot: receiptExtras?.receiptTaxSnapshot ?? null
    };

    const payloadCore = {
      company_id: companyId,
      branch_id: branchId,
      cashier_id: cashierId,
      total,
      payment_method: paymentMethod,
      currency_code: curr,
      receipt_customer_snapshot: receiptExtras?.receiptCustomerSnapshot ?? null,
      receipt_tax_snapshot: receiptExtras?.receiptTaxSnapshot ?? null
    };

    return insertSalePayloads(saleId, payloadFull, payloadPaymentsOnly, payloadCore, resolvedItems);
  },

  /** Compatibilidad: genera UUID en el cliente y delega en `createSaleWithId` (mismo flujo que el POS local-first). */
  async createSale(
    companyId: string,
    branchId: string,
    cashierId: string,
    items: CartItem[],
    paymentMethod: "cash" | "card" | "mixed",
    cashAmount: number,
    cardAmount: number,
    paymentResult: ProcessPaymentResult,
    customerId?: string | null,
    invoiceType: "ticket_simple" | "factura_fiscal" = "ticket_simple"
  ) {
    const provisionalId = crypto.randomUUID();
    return posRepository.createSaleWithId(
      provisionalId,
      companyId,
      branchId,
      cashierId,
      items,
      paymentMethod,
      cashAmount,
      cardAmount,
      paymentResult,
      customerId,
      invoiceType,
      undefined
    );
  }
};
