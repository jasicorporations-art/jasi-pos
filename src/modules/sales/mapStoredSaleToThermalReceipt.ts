import { coerceSupportedCurrencyCode } from "@/lib/currencyCatalog";
import type { ThermalReceiptModel, ThermalTaxLine } from "@/modules/print/thermalReceiptModel";
import type { ReceiptLayoutContext, StoredSaleDetail } from "@/modules/sales/salesHistoryTypes";

function lineDescription(it: StoredSaleDetail["saleItems"][0]): string {
  const s = typeof it.snapshotName === "string" ? it.snapshotName.trim() : "";
  if (s.length > 0) return s;
  const fb = typeof it.fallbackProductName === "string" ? it.fallbackProductName.trim() : "";
  if (fb.length > 0) return fb;
  return "Ítem";
}

function coerceTaxLines(raw: unknown): ThermalTaxLine[] {
  if (!Array.isArray(raw)) return [];
  const out: ThermalTaxLine[] = [];
  for (const row of raw) {
    if (typeof row !== "object" || row === null) continue;
    const r = row as Record<string, unknown>;
    const label = typeof r.label === "string" ? r.label : "";
    const amountNum = typeof r.amount === "number" ? r.amount : Number(r.amount);
    if (!label.trim() || !Number.isFinite(amountNum)) continue;
    out.push({ label, amount: amountNum });
  }
  return out;
}

function coerceCustomer(raw: unknown, isFiscal: boolean): ThermalReceiptModel["customer"] | null {
  if (!isFiscal || !raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const nombre =
    (typeof o.nombre === "string" && o.nombre.trim()) ||
    (typeof o.nombre_completo_o_razon_social === "string" && o.nombre_completo_o_razon_social.trim()) ||
    "";
  if (!nombre) return null;
  const fiscalRaw = o.identificacion_fiscal ?? o.fiscal ?? null;
  return {
    name: nombre,
    fiscalId: typeof fiscalRaw === "string" ? fiscalRaw : null,
    address: typeof o.direccion === "string" ? o.direccion : null,
    phone: typeof o.telefono === "string" ? o.telefono : null
  };
}

function pmLabel(pm: string): string {
  if (pm === "cash") return "Efectivo";
  if (pm === "card") return "Tarjeta";
  if (pm === "mixed") return "Mixto";
  return pm;
}

const REPRINT_MARK = "RE-IMPRESIÓN / DUPLICADO";

export function mapStoredSaleToThermalReceipt(
  detail: StoredSaleDetail,
  ctx: ReceiptLayoutContext
): ThermalReceiptModel {
  const isFiscal = detail.invoiceType === "factura_fiscal";
  const dt = new Date(detail.createdAt);
  const printedAtLabel = Number.isNaN(dt.valueOf())
    ? detail.createdAt
    : `${dt.toLocaleDateString("es-DO")} ${dt.toLocaleTimeString("es-DO", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      })}`;

  const items = detail.saleItems.map((it) => {
    const qty = Number(it.quantity) || 0;
    const unit = Math.max(0, Number(it.unitPrice) - Number(it.discount || 0));
    const lineTotal = unit * qty;
    return { qty, description: lineDescription(it), unitPrice: unit, lineTotal };
  });

  const taxLines = coerceTaxLines(detail.receiptTaxSnapshot);
  const cust = coerceCustomer(detail.receiptCustomerSnapshot, isFiscal);

  const ccy = coerceSupportedCurrencyCode(detail.currencyCode ?? undefined);

  return {
    saleId: detail.saleId,
    printedAtLabel,
    companyName: ctx.companyName,
    companyRnc: ctx.companyRnc ?? undefined,
    branchName: ctx.branchName ?? undefined,
    addressLine: ctx.addressLine ?? undefined,
    phoneLine: ctx.phoneLine ?? undefined,
    logoUrl: ctx.logoUrl ?? undefined,
    documentTitle: isFiscal ? "FACTURA EMPRESARIAL (reimpresión)" : "TICKET (reimpresión)",
    isFiscalReceipt: isFiscal,
    customer: cust,
    items,
    taxLines,
    grandTotal: Number(detail.total) || 0,
    paymentMethodLabel: pmLabel(detail.paymentMethod),
    currencyCode: ccy,
    paperWidthMm: ctx.paperWidthMm,
    footerWatermark: REPRINT_MARK
  };
}
