import { useEffect, useState } from "react";
import { getSalesReportingRange, toIsoTimestampForPostgrest } from "@/lib/salesReportingRange";
import { supabase } from "@/lib/supabase";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";

/** Suma de `total` de ventas remotas para el rango “hoy” (misma lógica que Cobrado hoy). */
export function useTodayCobradoTotal() {
  const { activeCompanyId } = useCompany();
  const { activeBranchId } = useBranch();
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeCompanyId || !activeBranchId) {
      setTotal(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      const { from, to } = getSalesReportingRange("today", new Date().toISOString().slice(0, 10));
      const fromIso = toIsoTimestampForPostgrest(from);
      const toIso = toIsoTimestampForPostgrest(to);

      const run = async (cols: string) =>
        supabase
          .from("sales")
          .select(cols)
          .eq("company_id", activeCompanyId)
          .eq("branch_id", activeBranchId)
          .gte("created_at", fromIso)
          .lte("created_at", toIso);

      let { data, error } = await run("total");
      const blob = error ? `${error.message} ${(error as { details?: string }).details ?? ""}` : "";
      const retryCore =
        error &&
        /column|does not exist|42703|PGRST204|PGRST100|failed to parse|malformed/i.test(blob);

      if (retryCore) {
        const second = await run("total");
        data = second.data;
        error = second.error;
      }

      if (cancelled) return;

      if (error || !Array.isArray(data)) {
        setTotal(0);
        setLoading(false);
        return;
      }

      const rows = data as { total?: unknown }[];
      const sum = rows.reduce((acc, row) => acc + Number(row.total ?? 0), 0);
      setTotal(sum);
      setLoading(false);
    }

    void load();
    const interval = window.setInterval(() => void load(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeCompanyId, activeBranchId]);

  return { total: total ?? 0, loading, hasContext: !!(activeCompanyId && activeBranchId) };
}
