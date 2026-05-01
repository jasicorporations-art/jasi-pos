import type { SupportedCurrencyCode } from "@/lib/currencyCatalog";
import { CURRENCY_MAP, coerceSupportedCurrencyCode, DEFAULT_CURRENCY_CODE } from "@/lib/currencyCatalog";

function localeForCurrency(code: SupportedCurrencyCode): string {
  switch (code) {
    case "DOP":
      return "es-DO";
    case "USD":
      return "en-US";
    case "EUR":
      return "es-ES";
    case "MXN":
      return "es-MX";
    case "COP":
      return "es-CO";
    default:
      return "es-DO";
  }
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(currencyCode: SupportedCurrencyCode): Intl.NumberFormat {
  const meta = CURRENCY_MAP[currencyCode];
  const cacheKey = `${currencyCode}:${meta.decimals}`;
  const existing = formatterCache.get(cacheKey);
  if (existing) return existing;
  const nf = new Intl.NumberFormat(localeForCurrency(currencyCode), {
    style: "currency",
    currency: currencyCode,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals
  });
  formatterCache.set(cacheKey, nf);
  return nf;
}

/** Formato global de montos usando Intl.NumberFormat y el catálogo de decimales. */
export function formatCurrency(amount: number, currencyCode?: string | null): string {
  const code = coerceSupportedCurrencyCode(currencyCode ?? undefined);
  const n = Number.isFinite(amount) ? amount : 0;
  return getFormatter(code).format(n);
}

export { DEFAULT_CURRENCY_CODE };
