import type { ThermalReceiptModel } from "@/modules/print/thermalReceiptModel";

export type SaleHistoryRow = {
  id: string;
  total: number;
  createdAt: string;
  paymentMethod: string;
  invoiceType: "ticket_simple" | "factura_fiscal";
  cashierId: string;
  customerId?: string | null;
  customerLabel: string | null;
  currencyCode: string | null;
  source: "supabase" | "sqlite";
};

export type StoredSaleDetail = {
  saleId: string;
  branchId?: string | null;
  companyId?: string | null;
  total: number;
  createdAt: string;
  paymentMethod: string;
  invoiceType: "ticket_simple" | "factura_fiscal";
  cashierId: string;
  receiptCustomerSnapshot: unknown | null;
  receiptTaxSnapshot: unknown | null;
  currencyCode: string | null;
  saleItems: Array<{
    quantity: number;
    unitPrice: number;
    discount: number;
    snapshotName?: string | null;
    fallbackProductName?: string | null;
  }>;
  source: "supabase" | "sqlite";
};

export type ReceiptLayoutContext = Pick<
  ThermalReceiptModel,
  "companyName" | "companyRnc" | "addressLine" | "phoneLine" | "branchName" | "logoUrl"
> & { paperWidthMm: 58 | 80 };
