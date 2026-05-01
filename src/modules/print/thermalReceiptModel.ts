import type { SupportedCurrencyCode } from "@/lib/currencyCatalog";

export type ThermalReceiptCustomer = {
  name: string;
  fiscalId?: string | null;
  address?: string | null;
  phone?: string | null;
};

export type ThermalLineItem = {
  qty: number;
  description: string;
  unitPrice: number;
  lineTotal: number;
};

export type ThermalTaxLine = {
  label: string;
  amount: number;
};

export type ThermalReceiptModel = {
  saleId: string;
  printedAtLabel: string;
  companyName: string;
  companyRnc?: string | null;
  branchName?: string | null;
  /** Dirección fiscal / comercial visible en ticket */
  addressLine?: string | null;
  phoneLine?: string | null;
  logoUrl?: string | null;
  documentTitle: string;
  isFiscalReceipt: boolean;
  customer?: ThermalReceiptCustomer | null;
  items: ThermalLineItem[];
  /** Líneas de impuesto extra (ej. parte ITBIS/IVA calculada desde el total). */
  taxLines: ThermalTaxLine[];
  grandTotal: number;
  paymentMethodLabel?: string | null;
  currencyCode: SupportedCurrencyCode | string;
  paperWidthMm: 58 | 80;
  /** Ej. segunda copia en térmico (mitiga fraude). */
  footerWatermark?: string | null;
};
