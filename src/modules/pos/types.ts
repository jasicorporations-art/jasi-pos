export type Product = {
  id: string;
  name: string;
  barcode: string;
  sale_price: number;
  stock: number;
  min_stock: number;
};

export type CartItem = {
  productId: string;
  name: string;
  barcode: string;
  unitPrice: number;
  quantity: number;
  discount: number;
  stock: number;
  minStock: number;
};

/** Datos del cliente congelados al cobrar (recibo / auditoría). */
export type ReceiptCustomerSnapshot = {
  nombre: string;
  identificacion_fiscal?: string | null;
  direccion?: string | null;
  telefono?: string | null;
};

/** Líneas impositivas informativas al momento de emitir la venta. */
export type ReceiptTaxSnapshotLine = {
  label: string;
  amount: number;
};

export type PendingSale = {
  id: string;
  createdAt: string;
  cashierId: string;
  companyId: string;
  branchId: string;
  total: number;
  paymentMethod: "cash" | "card" | "mixed";
  cashAmount?: number;
  cardAmount?: number;
  paymentReference?: string | null;
  paymentProvider?: string | null;
  paymentStatus?: string | null;
  customerId?: string | null;
  invoiceType?: "ticket_simple" | "factura_fiscal";
  items: CartItem[];
  receiptCustomerSnapshot?: ReceiptCustomerSnapshot | null;
  receiptTaxSnapshot?: ReceiptTaxSnapshotLine[] | null;
  currencyCode?: string | null;
};
