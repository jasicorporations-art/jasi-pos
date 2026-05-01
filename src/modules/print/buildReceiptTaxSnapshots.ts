import type { ReceiptTaxSnapshotLine } from "@/modules/pos/types";
import type { PrinterSettingsSnapshot } from "@/modules/print/printerSettingsStorage";
import { splitInclusiveTax } from "@/modules/print/taxReceiptBreakdown";

/** Líneas fiscales informativas a persistir junto al recibo cuando el usuario activa desglose. */
export function buildReceiptTaxSnapshots(
  grandTotal: number,
  printer: PrinterSettingsSnapshot
): ReceiptTaxSnapshotLine[] | null {
  if (!printer.showTaxBreakdown || printer.taxPercentInclusive <= 0 || !Number.isFinite(grandTotal) || grandTotal <= 0)
    return null;
  const { taxableBase, taxAmount, taxPercent } = splitInclusiveTax(grandTotal, printer.taxPercentInclusive);
  return [
    { label: `Base gravada (${taxPercent}%)`, amount: taxableBase },
    { label: `${printer.taxLabel} (${taxPercent}%)`, amount: taxAmount }
  ];
}
