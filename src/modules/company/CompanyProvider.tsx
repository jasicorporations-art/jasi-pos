import { createContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/modules/auth/useAuth";
import { companyRepository } from "@/modules/company/companyRepository";
import { CompanyMembership } from "@/modules/company/types";

const ACTIVE_COMPANY_KEY = "active_company_id";

type CompanyContextValue = {
  memberships: CompanyMembership[];
  activeCompanyId: string | null;
  loading: boolean;
  setActiveCompanyId: (companyId: string) => void;
  refreshMemberships: () => Promise<void>;
};

export const CompanyContext = createContext<CompanyContextValue | undefined>(undefined);

export function CompanyProvider({ children }: { children: React.ReactNode }) {
  const { session, loading: authLoading } = useAuth();
  const [memberships, setMemberships] = useState<CompanyMembership[]>([]);
  const [activeCompanyId, setActiveCompanyIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadMemberships() {
    if (!session) {
      setMemberships([]);
      setActiveCompanyIdState(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const list = await companyRepository.listMemberships();
    setMemberships(list);

    const saved = localStorage.getItem(ACTIVE_COMPANY_KEY);
    const canUseSaved = saved && list.some((item) => item.company_id === saved);
    const initial = canUseSaved ? saved : list[0]?.company_id ?? null;
    setActiveCompanyIdState(initial);
    if (initial) localStorage.setItem(ACTIVE_COMPANY_KEY, initial);
    setLoading(false);
  }

  /** Evita carrera al refrescar: mientras Supabase restaura sesión, no marcar "sin empresa" y mandar a onboarding. */
  useEffect(() => {
    if (authLoading) {
      setLoading(true);
      return;
    }
    void loadMemberships();
  }, [session, authLoading]);

  const value = useMemo<CompanyContextValue>(
    () => ({
      memberships,
      activeCompanyId,
      loading,
      setActiveCompanyId(companyId: string) {
        setActiveCompanyIdState(companyId);
        localStorage.setItem(ACTIVE_COMPANY_KEY, companyId);
      },
      async refreshMemberships() {
        await loadMemberships();
      }
    }),
    [activeCompanyId, loading, memberships]
  );

  return <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>;
}
