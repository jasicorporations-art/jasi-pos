import { coerceSupportedCurrencyCode } from "@/lib/currencyCatalog";
import { splitInclusiveTax } from "@/modules/print/taxReceiptBreakdown";
import type { PrinterSettingsSnapshot } from "@/modules/print/printerSettingsStorage";
import type { ThermalReceiptModel, ThermalTaxLine } from "@/modules/print/thermalReceiptModel";
import type { Customer } from "@/modules/customers/customerTypes";
import type { CartItem } from "@/modules/pos/types";

function paymentLabel(method: "cash" | "card" | "mixed"): string {
  if (method === "cash") return "Efectivo";
  if (method === "card") return "Tarjeta";
  return "Mixto";
}

/** Arma payload de ticket desde carrito tras checkout (snapshot inmutable). */
export function buildThermalReceiptFromSale(input: {
  saleId: string;
  currencyCode: string;
  invoiceType: "ticket_simple" | "factura_fiscal";
  companyName: string;
  companyRnc?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  branchName?: string | null;
  logoUrl?: string | null;
  customer: Customer | null;
  cart: CartItem[];
  grandTotal: number;
  paymentMethod: "cash" | "card" | "mixed";
  printerSettings: PrinterSettingsSnapshot;
}): ThermalReceiptModel {
  const dt = new Date();
  const printedAtLabel =
    `${dt.toLocaleDateString("es-DO")} ${dt.toLocaleTimeString("es-DO", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    })}`;

  const items = input.cart.map((it) => {
    const qty = it.quantity;
    const unitPrice = Math.max(0, it.unitPrice - (it.discount ?? 0));
    const lineTotal = unitPrice * qty;
    return {
      qty,
      description: it.name,
      unitPrice,
      lineTotal
    };
  });

  const taxLines: ThermalTaxLine[] = [];

  if (input.printerSettings.showTaxBreakdown && input.printerSettings.taxPercentInclusive > 0 && input.grandTotal > 0) {
    const { taxableBase, taxAmount, taxPercent } = splitInclusiveTax(
      input.grandTotal,
      input.printerSettings.taxPercentInclusive
    );
    taxLines.push({
      label: `Base gravada (${taxPercent}%)`,
      amount: taxableBase
    });
    taxLines.push({
      label: `${input.printerSettings.taxLabel} (${taxPercent}%)`,
      amount: taxAmount
    });
  }

  const ccy = coerceSupportedCurrencyCode(input.currencyCode);
  const isFiscal = input.invoiceType === "factura_fiscal";

  return {
    saleId: input.saleId,
    printedAtLabel,
    companyName: input.companyName,
    companyRnc: input.companyRnc ?? undefined,
    branchName: input.branchName ?? undefined,
    addressLine: input.companyAddress ?? undefined,
    phoneLine: input.companyPhone ?? undefined,
    logoUrl: input.logoUrl ?? undefined,
    documentTitle: isFiscal ? "FACTURA EMPRESARIAL (TICKET)" : "TICKET SIMPLE",
    isFiscalReceipt: isFiscal,
    customer:
      input.customer && isFiscal
        ? {
            name: input.customer.nombre_completo_o_razon_social,
            fiscalId: input.customer.identificacion_fiscal,
            address: input.customer.direccion,
            phone: input.customer.telefono
          }
        : null,
    items,
    taxLines,
    grandTotal: input.grandTotal,
    paymentMethodLabel: paymentLabel(input.paymentMethod),
    currencyCode: ccy,
    paperWidthMm: input.printerSettings.paperWidthMm
  };
}
