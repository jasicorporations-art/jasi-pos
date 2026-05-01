import { create } from "zustand";
import { coerceSupportedCurrencyCode } from "@/lib/currencyCatalog";
import { formatCurrency } from "@/lib/formatCurrency";
import { logAuditEvent } from "@/modules/audit/auditService";
import { ProcessPaymentResult } from "@/modules/payments/PaymentService";
import { localApplySaleStockDeduction, localFindProductByBarcode, localSearchProducts } from "@/modules/local-db/localProductRepo";
import { localInsertPendingSale } from "@/modules/local-db/localSaleRepo";
import { syncManager } from "@/modules/sync/syncManager";
import {
  CartItem,
  PendingSale,
  Product,
  type ReceiptCustomerSnapshot,
  type ReceiptTaxSnapshotLine
} from "@/modules/pos/types";

type PaymentMethod = "cash" | "card" | "mixed";
type InvoiceType = "ticket_simple" | "factura_fiscal";

function buildSaleAuditMetadata(input: {
  total: number;
  paymentMethod: PaymentMethod;
  cashAmount: number;
  cardAmount: number;
  paymentResult: ProcessPaymentResult;
  itemsCount: number;
  invoiceType?: InvoiceType;
  currencyCode?: string | null;
}) {
  const { total, paymentMethod, cashAmount, cardAmount, paymentResult, itemsCount, invoiceType, currencyCode } =
    input;
  const ccy = coerceSupportedCurrencyCode(currencyCode ?? undefined);
  let methodLabel = "";
  if (paymentMethod === "cash") methodLabel = "Efectivo";
  else if (paymentMethod === "card") methodLabel = "Tarjeta";
  else methodLabel = "Mixto (efectivo + tarjeta)";
  return {
    total,
    total_formatted: formatCurrency(Number(total), ccy),
    currency_code: ccy,
    payment_method: paymentMethod,
    payment_method_label: methodLabel,
    cash_amount: Number(cashAmount),
    card_amount: Number(cardAmount),
    cash_formatted: formatCurrency(Number(cashAmount), ccy),
    card_formatted: formatCurrency(Number(cardAmount), ccy),
    payment_provider: paymentResult.provider,
    payment_status: paymentResult.status,
    payment_reference: paymentResult.reference ?? null,
    invoice_type: invoiceType ?? "ticket_simple",
    items_count: itemsCount
  };
}

type PosStore = {
  cart: CartItem[];
  quickSearchResults: Product[];
  addByBarcode: (companyId: string, barcode: string) => Promise<void>;
  searchProduct: (companyId: string, query: string) => Promise<void>;
  addProduct: (product: Product) => void;
  addManualItem: (input: { name: string; unitPrice: number; quantity: number; barcode?: string }) => void;
  setDiscount: (productId: string, discount: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeLine: (productId: string) => void;
  clearCart: () => void;
  total: () => number;
  checkout: (
    companyId: string,
    branchId: string,
    cashierId: string,
    paymentMethod: PaymentMethod,
    cashAmount: number,
    cardAmount: number,
    paymentResult: ProcessPaymentResult,
    customerId?: string | null,
    invoiceType?: InvoiceType,
    currencyCode?: string | null,
    receiptCustomerSnapshot?: ReceiptCustomerSnapshot | null,
    receiptTaxSnapshot?: ReceiptTaxSnapshotLine[] | null
  ) => Promise<string>;
  syncPendingSales: (companyId: string, branchId: string) => Promise<void>;
};

export const usePos = create<PosStore>((set, get) => ({
  cart: [],
  quickSearchResults: [],
  async addByBarcode(companyId, barcode) {
    const safeBarcode = barcode.trim();
    if (!safeBarcode) throw new Error("Ingresa o escanea un código primero");

    let product = await localFindProductByBarcode(companyId, safeBarcode);
    if (!product && syncManager.isOnline()) {
      await syncManager.pullProducts(companyId);
      product = await localFindProductByBarcode(companyId, safeBarcode);
    }

    if (!product) throw new Error("Producto no encontrado");
    get().addProduct(product);
  },
  async searchProduct(companyId, query) {
    if (!query.trim()) {
      set({ quickSearchResults: [] });
      return;
    }
    let products = await localSearchProducts(companyId, query, 10);

    if (products.length === 0 && syncManager.isOnline()) {
      await syncManager.pullProducts(companyId);
      products = await localSearchProducts(companyId, query, 10);
    }

    set({ quickSearchResults: products });
  },
  addProduct(product) {
    const existing = get().cart.find((item) => item.productId === product.id);
    if (existing) {
      set({
        cart: get().cart.map((item) =>
          item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item
        )
      });
      return;
    }
    set({
      cart: [
        ...get().cart,
        {
          productId: product.id,
          name: product.name,
          barcode: product.barcode,
          unitPrice: product.sale_price,
          quantity: 1,
          discount: 0,
          stock: product.stock,
          minStock: product.min_stock
        }
      ]
    });
  },
  addManualItem(input) {
    const productId = `manual-${crypto.randomUUID()}`;
    set({
      cart: [
        ...get().cart,
        {
          productId,
          name: input.name.trim(),
          barcode: input.barcode?.trim() || `MANUAL-${Date.now()}`,
          unitPrice: Math.max(0, input.unitPrice),
          quantity: Math.max(1, input.quantity),
          discount: 0,
          stock: 999999,
          minStock: 0
        }
      ]
    });
  },
  setDiscount(productId, discount) {
    set({
      cart: get().cart.map((item) =>
        item.productId === productId ? { ...item, discount: Math.max(0, discount) } : item
      )
    });
  },
  setQuantity(productId, quantity) {
    set({
      cart: get()
        .cart.map((item) => (item.productId === productId ? { ...item, quantity: Math.max(1, quantity) } : item))
        .filter((item) => item.quantity > 0)
    });
  },
  removeLine(productId) {
    set({ cart: get().cart.filter((item) => item.productId !== productId) });
  },
  clearCart() {
    set({ cart: [] });
  },
  total() {
    return get().cart.reduce((acc, item) => acc + (item.unitPrice - item.discount) * item.quantity, 0);
  },
  async checkout(
    companyId,
    branchId,
    cashierId,
    paymentMethod,
    cashAmount,
    cardAmount,
    paymentResult,
    customerId = null,
    invoiceType = "ticket_simple",
    currencyCode = null,
    receiptCustomerSnapshot = null,
    receiptTaxSnapshot = null
  ) {
    const items = get().cart;
    if (items.length === 0) throw new Error("No hay items en el carrito");

    const saleId = crypto.randomUUID();

    const offlineSale: PendingSale = {
      id: saleId,
      cashierId,
      companyId,
      branchId,
      createdAt: new Date().toISOString(),
      paymentMethod,
      cashAmount,
      cardAmount,
      paymentReference: paymentResult.reference ?? null,
      paymentProvider: paymentResult.provider,
      paymentStatus: paymentResult.status,
      customerId,
      invoiceType,
      total: get().total(),
      items,
      currencyCode: currencyCode ?? null,
      receiptCustomerSnapshot: receiptCustomerSnapshot ?? null,
      receiptTaxSnapshot: receiptTaxSnapshot ?? null
    };

    await localInsertPendingSale(offlineSale);
    await localApplySaleStockDeduction(items);

    void logAuditEvent({
      actorUserId: cashierId,
      action: "pos.checkout.local_sqlite",
      entityType: "sale",
      entityId: saleId,
      companyId,
      branchId,
      metadata: buildSaleAuditMetadata({
        total: offlineSale.total,
        paymentMethod,
        cashAmount,
        cardAmount,
        paymentResult,
        itemsCount: offlineSale.items.length,
        invoiceType,
        currencyCode
      })
    });

    set({ cart: [] });

    if (syncManager.isOnline()) {
      void syncManager.syncPendingSales(companyId, branchId);
    }

    return saleId;
  },
  async syncPendingSales(companyId, branchId) {
    if (!syncManager.isOnline()) return;
    await syncManager.syncPendingSales(companyId, branchId);
  }
}));
