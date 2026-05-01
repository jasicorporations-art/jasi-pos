/** Catálogo alineado a public.supported_currencies (UI y formateo sin round-trip a BD). */
export const CURRENCY_CATALOG = [
  { code: "DOP" as const, nameEs: "Peso Dominicano", symbol: "RD$", decimals: 2, flagEmoji: "🇩🇴" },
  { code: "USD" as const, nameEs: "Dólar estadounidense", symbol: "$", decimals: 2, flagEmoji: "🇺🇸" },
  { code: "EUR" as const, nameEs: "Euro", symbol: "€", decimals: 2, flagEmoji: "🇪🇺" },
  { code: "MXN" as const, nameEs: "Peso mexicano", symbol: "$", decimals: 2, flagEmoji: "🇲🇽" },
  { code: "COP" as const, nameEs: "Peso colombiano", symbol: "$", decimals: 0, flagEmoji: "🇨🇴" }
] as const;

export type SupportedCurrencyCode = (typeof CURRENCY_CATALOG)[number]["code"];

export const DEFAULT_CURRENCY_CODE: SupportedCurrencyCode = "DOP";

export const CURRENCY_MAP: Record<SupportedCurrencyCode, (typeof CURRENCY_CATALOG)[number]> =
  Object.fromEntries(CURRENCY_CATALOG.map((c) => [c.code, c])) as Record<
    SupportedCurrencyCode,
    (typeof CURRENCY_CATALOG)[number]
  >;

export function isSupportedCurrencyCode(value: string | null | undefined): value is SupportedCurrencyCode {
  if (!value) return false;
  const u = String(value).trim().toUpperCase();
  return u in CURRENCY_MAP;
}

export function coerceSupportedCurrencyCode(value: string | null | undefined): SupportedCurrencyCode {
  return isSupportedCurrencyCode(value) ? value : DEFAULT_CURRENCY_CODE;
}

/** Prefer ISO guardado en metadata (ej. auditoría POS); si no, la moneda del negocio activo. */
export function resolveCurrencyCode(
  fromMeta: string | null | undefined,
  companyFallback: SupportedCurrencyCode
): SupportedCurrencyCode {
  return isSupportedCurrencyCode(fromMeta) ? fromMeta : companyFallback;
}
