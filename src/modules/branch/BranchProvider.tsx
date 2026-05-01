import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { useCompany } from "@/modules/company/useCompany";
import { branchRepository } from "@/modules/branch/branchRepository";
import { BranchMembership } from "@/modules/branch/types";

const ACTIVE_BRANCH_KEY = "active_branch_id";

type BranchContextValue = {
  memberships: BranchMembership[];
  activeBranchId: string | null;
  activeBranch: BranchMembership["branch"] | null;
  activeBusinessType: "general" | "supermercado" | "ferreteria" | "repuestos" | "ropa";
  loading: boolean;
  setActiveBranchId: (branchId: string) => void;
  /** Recarga membresías. Si pasas id, esa sucursal queda seleccionada (si tienes acceso). */
  refreshBranches: (preferredBranchId?: string | null) => Promise<void>;
};

export const BranchContext = createContext<BranchContextValue | undefined>(undefined);

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const { activeCompanyId, loading: companyLoading } = useCompany();
  const [memberships, setMemberships] = useState<BranchMembership[]>([]);
  const [activeBranchId, setActiveBranchIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshBranches = useCallback(
    async (preferredBranchId?: string | null) => {
      if (!activeCompanyId) {
        setMemberships([]);
        setActiveBranchIdState(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      const list = await branchRepository.listMemberships(activeCompanyId);
      setMemberships(list);

      const saved = localStorage.getItem(ACTIVE_BRANCH_KEY);
      const preferred =
        preferredBranchId && list.some((item) => item.branch_id === preferredBranchId)
          ? preferredBranchId
          : null;
      const canUseSaved = saved && list.some((item) => item.branch_id === saved);
      const initial = preferred ?? (canUseSaved ? saved : null) ?? list[0]?.branch_id ?? null;
      setActiveBranchIdState(initial);
      if (initial) localStorage.setItem(ACTIVE_BRANCH_KEY, initial);
      setLoading(false);
    },
    [activeCompanyId]
  );

  useEffect(() => {
    if (companyLoading) {
      setLoading(true);
      return;
    }
    void refreshBranches();
  }, [refreshBranches, companyLoading]);

  const value = useMemo<BranchContextValue>(
    () => ({
      memberships,
      activeBranchId,
      activeBranch: memberships.find((item) => item.branch_id === activeBranchId)?.branch ?? null,
      activeBusinessType: (memberships.find((item) => item.branch_id === activeBranchId)?.branch.business_type ??
        "general") as BranchContextValue["activeBusinessType"],
      loading,
      setActiveBranchId(branchId: string) {
        setActiveBranchIdState(branchId);
        localStorage.setItem(ACTIVE_BRANCH_KEY, branchId);
      },
      refreshBranches
    }),
    [activeBranchId, loading, memberships, refreshBranches]
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}
