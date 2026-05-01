import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { getSalesReportingRange, toIsoTimestampForPostgrest, type SalesRangeMode } from "@/lib/salesReportingRange";
import { supabase } from "@/lib/supabase";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";

type SaleRow = {
  id: string;
  total: number;
  cash_amount?: number;
  card_amount?: number;
  payment_method: "cash" | "card" | "mixed";
  created_at: string;
  cashier_id: string;
};

export function CobradoHoyPage() {
  const { activeCompanyId } = useCompany();
  const { activeBranchId } = useBranch();
  const { formatCurrency } = useCurrencyFormatting();
  const { advancedReports, snapshot } = usePlanLimits();
  const [mode, setMode] = useState<SalesRangeMode>("today");
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(false);

  async function loadSales() {
    if (!activeCompanyId || !activeBranchId) return;
    setLoading(true);
    const { from, to } = getSalesReportingRange(mode, selectedDate);

    const SELECT_EXTENDED =
      "id,total,cash_amount,card_amount,payment_method,created_at,cashier_id" as const;
    const SELECT_CORE = "id,total,payment_method,created_at,cashier_id" as const;

    const fromIso = toIsoTimestampForPostgrest(from);
    const toIso = toIsoTimestampForPostgrest(to);

    const query = (sel: string) =>
      supabase
        .from("sales")
        .select(sel)
        .eq("company_id", activeCompanyId)
        .eq("branch_id", activeBranchId)
        .gte("created_at", fromIso)
        .lte("created_at", toIso)
        .order("created_at", { ascending: false });

    let { data, error } = await query(SELECT_EXTENDED);

    // Sin migración 012: faltan columnas de efectivo/tarjeta. Errores de parseo por columnas o esquema.
    const blob = error ? `${error.message} ${(error as { details?: string }).details ?? ""}` : "";
    const needsLegacySelect =
      error &&
      /column|does not exist|42703|PGRST204|PGRST100|cash_amount|schema cache|failed to parse|malformed/i.test(
        blob
      );

    if (needsLegacySelect) {
      const second = await query(SELECT_CORE);
      data = second.data;
      error = second.error;
    }

    if (!error && Array.isArray(data)) setSales(data as unknown as SaleRow[]);
    else if (error) setSales([]);
    setLoading(false);
  }

  useEffect(() => {
    if (!advancedReports && mode !== "today") {
      setMode("today");
      toast.message("Plan Starter incluye sólo vista «Hoy». Mejorá plan para rangos históricos.", {
        action: { label: "Ver planes", onClick: () => (window.location.href = "/billing") }
      });
    }
  }, [advancedReports, mode]);

  useEffect(() => {
    void loadSales();
  }, [activeCompanyId, activeBranchId, mode, selectedDate]);

  const totalAmount = useMemo(() => sales.reduce((acc, item) => acc + Number(item.total), 0), [sales]);
  const totalCount = sales.length;
  const cashTotal = useMemo(
    () => sales.reduce((acc, item) => acc + Number(item.cash_amount ?? (item.payment_method === "cash" ? item.total : 0)), 0),
    [sales]
  );
  const cardTotal = useMemo(
    () => sales.reduce((acc, item) => acc + Number(item.card_amount ?? (item.payment_method === "card" ? item.total : 0)), 0),
    [sales]
  );

  return (
    <div className="space-y-4 text-white">
      <section className="rounded bg-slate-900 p-4">
        <h1 className="mb-3 text-2xl font-bold">Cobrado hoy</h1>
        {snapshot?.planType === "starter" && (
          <p className="mb-3 text-xs text-amber-200/85">
            Plan Starter · rangos históricos en{" "}
            <Link className="text-blue-400 underline" to="/billing">
              bronze o plata
            </Link>
            .
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button className={`rounded px-3 py-2 ${mode === "today" ? "bg-emerald-700" : "bg-slate-800"}`} onClick={() => setMode("today")}>
            Hoy
          </button>
          <button
            type="button"
            disabled={!advancedReports}
            title={advancedReports ? "" : "Mejor plan requerido"}
            className={`rounded px-3 py-2 ${mode === "week" ? "bg-emerald-700" : "bg-slate-800"} disabled:opacity-35`}
            onClick={() => advancedReports && setMode("week")}
          >
            Semana
          </button>
          <button
            type="button"
            disabled={!advancedReports}
            className={`rounded px-3 py-2 ${mode === "month" ? "bg-emerald-700" : "bg-slate-800"} disabled:opacity-35`}
            onClick={() => advancedReports && setMode("month")}
          >
            Mes
          </button>
          <button
            type="button"
            disabled={!advancedReports}
            className={`rounded px-3 py-2 ${mode === "date" ? "bg-emerald-700" : "bg-slate-800"} disabled:opacity-35`}
            onClick={() => advancedReports && setMode("date")}
          >
            Fecha específica
          </button>
          {mode === "date" && (
            <input
              className="rounded border border-slate-700 bg-slate-800 px-3 py-2"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <article className="rounded bg-slate-900 p-4">
          <p className="text-sm text-slate-300">Total cobrado</p>
          <p className="text-3xl font-bold">{formatCurrency(totalAmount)}</p>
        </article>
        <article className="rounded bg-slate-900 p-4">
          <p className="text-sm text-slate-300">Ventas realizadas</p>
          <p className="text-3xl font-bold">{totalCount}</p>
        </article>
        <article className="rounded bg-slate-900 p-4">
          <p className="text-sm text-slate-300">Efectivo</p>
          <p className="text-2xl font-bold">{formatCurrency(cashTotal)}</p>
        </article>
        <article className="rounded bg-slate-900 p-4">
          <p className="text-sm text-slate-300">Tarjeta</p>
          <p className="text-2xl font-bold">{formatCurrency(cardTotal)}</p>
        </article>
      </section>

      <section className="rounded bg-slate-900 p-4">
        <h2 className="mb-3 text-lg font-semibold">Detalle de cobros</h2>
        {loading && <p className="text-sm text-slate-300">Cargando...</p>}
        {!loading && sales.length === 0 && <p className="text-sm text-slate-400">No hay cobros en el rango seleccionado.</p>}
        <div className="space-y-2">
          {sales.map((sale) => (
            <article key={sale.id} className="flex items-center justify-between rounded bg-slate-800 p-3">
              <div>
                <p className="font-medium">Venta #{sale.id.slice(0, 8)}</p>
                <p className="text-xs text-slate-400">{new Date(sale.created_at).toLocaleString()}</p>
                <p className="text-xs uppercase text-slate-300">{sale.payment_method}</p>
              </div>
              <p className="text-xl font-bold">{formatCurrency(Number(sale.total))}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
