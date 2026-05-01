/**
 * Desglose informativo cuando los precios del POS llevan ITBIS/IVA incluido en el total.
 */

export type InclusiveTaxBreakdown = {
  taxableBase: number;
  taxAmount: number;
  taxPercent: number;
};

/** total = base * (1 + p/100) */
export function splitInclusiveTax(total: number, percent: number): InclusiveTaxBreakdown {
  const p = Math.max(0, Math.min(100, percent));
  if (!Number.isFinite(total) || total <= 0) {
    return { taxableBase: 0, taxAmount: 0, taxPercent: p };
  }
  if (p === 0) {
    return { taxableBase: total, taxAmount: 0, taxPercent: p };
  }
  const divisor = 1 + p / 100;
  const taxableBase = total / divisor;
  const taxAmount = total - taxableBase;
  return { taxableBase, taxAmount, taxPercent: p };
}
