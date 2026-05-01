import type { ReactNode } from "react";
import { createContext, useContext, useMemo } from "react";
import type { SupportedCurrencyCode } from "@/lib/currencyCatalog";
import { CURRENCY_MAP, coerceSupportedCurrencyCode } from "@/lib/currencyCatalog";
import { formatCurrency as formatCurrencyAmount } from "@/lib/formatCurrency";
import { useCompany } from "@/modules/company/useCompany";

export type CurrencyFormattingContextValue = {
  currencyCode: SupportedCurrencyCode;
  catalogEntry: (typeof CURRENCY_MAP)[SupportedCurrencyCode];
  formatCurrency: (amount: number) => string;
};

const CurrencyFormattingContext = createContext<CurrencyFormattingContextValue | undefined>(undefined);

export function CurrencyFormattingProvider({ children }: { children: ReactNode }) {
  const { memberships, activeCompanyId } = useCompany();

  const value = useMemo<CurrencyFormattingContextValue>(() => {
    const company = memberships.find((m) => m.company_id === activeCompanyId)?.company;
    const currencyCode = coerceSupportedCurrencyCode(company?.currency_code);
    const catalogEntry = CURRENCY_MAP[currencyCode];
    return {
      currencyCode,
      catalogEntry,
      formatCurrency: (amount: number) => formatCurrencyAmount(amount, currencyCode)
    };
  }, [activeCompanyId, memberships]);

  return <CurrencyFormattingContext.Provider value={value}>{children}</CurrencyFormattingContext.Provider>;
}

export function useCurrencyFormatting(): CurrencyFormattingContextValue {
  const ctx = useContext(CurrencyFormattingContext);
  if (!ctx) {
    throw new Error("useCurrencyFormatting debe usarse dentro de CurrencyFormattingProvider");
  }
  return ctx;
}
