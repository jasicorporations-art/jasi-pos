import { create } from "zustand";
import { supabase } from "@/lib/supabase";
import type { PlanType } from "@/modules/subscription/planConfig";

export type PlanLimitsSnapshot = {
  planType: PlanType;
  counts: { products: number; customers: number; branches: number };
  limits: { products: number | null; customers: number | null; branches: number | null };
  flags: { fiscalInvoicing: boolean; advancedReports: boolean; unlimitedBranches: boolean };
};

type PlanState = {
  loading: boolean;
  error: string | null;
  snapshot: PlanLimitsSnapshot | null;
  refresh: (companyId: string) => Promise<void>;
  /** Tras checkout o webhook: recarga también membresías de empresa */
  reset: () => void;
};

function parseRpc(data: unknown): PlanLimitsSnapshot | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  if (o.ok !== true) return null;
  const counts = o.counts as Record<string, number> | undefined;
  const limits = o.limits as Record<string, number | null> | undefined;
  const flags = o.flags as Record<string, boolean> | undefined;
  const planType = o.plan_type as PlanType | undefined;
  if (!planType || !counts || !limits || !flags) return null;
  return {
    planType,
    counts: {
      products: Number(counts.products ?? 0),
      customers: Number(counts.customers ?? 0),
      branches: Number(counts.branches ?? 0)
    },
    limits: {
      products: limits.products === null || limits.products === undefined ? null : Number(limits.products),
      customers: limits.customers === null || limits.customers === undefined ? null : Number(limits.customers),
      branches: limits.branches === null || limits.branches === undefined ? null : Number(limits.branches)
    },
    flags: {
      fiscalInvoicing: Boolean(flags.fiscal_invoicing),
      advancedReports: Boolean(flags.advanced_reports),
      unlimitedBranches: Boolean(flags.unlimited_branches)
    }
  };
}

export const usePlanStore = create<PlanState>((set) => ({
  loading: false,
  error: null,
  snapshot: null,
  reset: () => set({ snapshot: null, error: null }),
  async refresh(companyId: string) {
    set({ loading: true, error: null });
    const { data, error } = await supabase.rpc("check_company_plan_limits", { p_company_id: companyId });
    if (error) {
      set({ loading: false, error: error.message, snapshot: null });
      return;
    }
    const snapshot = parseRpc(data);
    set({ loading: false, snapshot, error: snapshot ? null : "Plan no disponible" });
  }
}));
