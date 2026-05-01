import { useEffect } from "react";
import { useCompany } from "@/modules/company/useCompany";
import { PLAN_LABELS } from "@/modules/subscription/planConfig";
import { usePlanStore } from "@/modules/subscription/planStore";
export type LimitKind = "products" | "customers" | "branches";

function atLimit(kind: LimitKind, used: number, max: number | null): boolean {
  if (max === null || max === undefined) return false;
  return used >= max;
}

/** Hook único para gating: conteos desde RPC + opción fallback del plan desde contexto empresa. */
export function usePlanLimits() {
  const { activeCompanyId } = useCompany();
  const { snapshot, loading, error, refresh, reset } = usePlanStore();

  useEffect(() => {
    if (!activeCompanyId) {
      reset();
      return;
    }
    void refresh(activeCompanyId);
  }, [activeCompanyId, reset, refresh]);

  const planLabel = snapshot ? PLAN_LABELS[snapshot.planType] : "—";

  const canAddProduct =
    !!snapshot &&
    !atLimit(
      "products",
      snapshot.counts.products,
      snapshot.limits.products
    );
  const canAddCustomer =
    !!snapshot &&
    !atLimit(
      "customers",
      snapshot.counts.customers,
      snapshot.limits.customers
    );
  const canAddBranch =
    !!snapshot &&
    !atLimit("branches", snapshot.counts.branches, snapshot.limits.branches);

  return {
    loading,
    error,
    snapshot,
    planType: snapshot?.planType ?? null,
    planLabel,
    fiscalInvoicing: snapshot?.flags.fiscalInvoicing ?? false,
    advancedReports: snapshot?.flags.advancedReports ?? false,
    unlimitedBranches: snapshot?.flags.unlimitedBranches ?? false,
    canAddProduct,
    canAddCustomer,
    canAddBranch,
    refresh: () => activeCompanyId && refresh(activeCompanyId)
  };
}
