import { useEffect, useMemo, useState } from "react";
import { AreaChart, Card, DonutChart, Metric, Text, Title } from "@tremor/react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";
import { financialService } from "@/modules/accounting/financialService";
import { ExpenseRow, LedgerRow, MarginAlert, ProfitLossSummary } from "@/modules/accounting/types";
import { EmptyState } from "@/shared/components/EmptyState";

type Mode = "today" | "week" | "month" | "date";

function toDateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

function getDateRange(mode: Mode, specificDate: string) {
  const now = new Date();
  if (mode === "today") return { from: toDateInput(now), to: toDateInput(now) };
  if (mode === "week") {
    const d = now.getDay();
    const diff = d === 0 ? 6 : d - 1;
    const start = new Date(now);
    start.setDate(now.getDate() - diff);
    return { from: toDateInput(start), to: toDateInput(now) };
  }
  if (mode === "month") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toDateInput(first), to: toDateInput(now) };
  }
  return { from: specificDate, to: specificDate };
}

export function AccountingDashboardPage() {
  const { activeCompanyId } = useCompany();
  const { activeBranchId } = useBranch();
  const { formatCurrency } = useCurrencyFormatting();
  const { advancedReports } = usePlanLimits();
  const [mode, setMode] = useState<Mode>("today");
  const [specificDate, setSpecificDate] = useState(toDateInput(new Date()));
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [alerts, setAlerts] = useState<MarginAlert[]>([]);
  const [summary, setSummary] = useState<ProfitLossSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const { from, to } = useMemo(() => getDateRange(mode, specificDate), [mode, specificDate]);

  async function loadData() {
    if (!activeCompanyId || !activeBranchId) return;
    setLoading(true);
    const [ledgerRows, expenseRows, marginAlerts] = await Promise.all([
      financialService.getLedgerRange(activeCompanyId, activeBranchId, from, to),
      financialService.getExpensesRange(activeCompanyId, activeBranchId, from, to),
      financialService.getMarginAlerts(activeCompanyId, activeBranchId)
    ]);
    setLedger(ledgerRows);
    setExpenses(expenseRows);
    setAlerts(marginAlerts);
    setSummary(financialService.summarizeProfitLoss(ledgerRows, expenseRows));
    setLoading(false);
  }

  useEffect(() => {
    if (!advancedReports && mode !== "today") setMode("today");
  }, [advancedReports, mode]);

  useEffect(() => {
    void loadData();
  }, [activeCompanyId, activeBranchId, from, to]);

  const chartData = useMemo(
    () =>
      ledger.map((row) => ({
        date: row.date,
        sales: Number(row.total_sales),
        costs: Number(row.total_costs),
        net: Number(row.net_profit)
      })),
    [ledger]
  );

  const donutData = [
    { name: "Utilidad Bruta", value: Number(summary?.grossProfit ?? 0) },
    { name: "Costos", value: Number(summary?.cogs ?? 0) },
    { name: "Gastos", value: Number(summary?.expenses ?? 0) }
  ];

  return (
    <div className="space-y-6 text-white">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-3 text-2xl font-semibold tracking-tight">Financial Command Center</h1>
          <button className={`rounded-md px-3 py-2 text-sm ${mode === "today" ? "bg-blue-600 text-white" : "bg-slate-800"}`} onClick={() => setMode("today")}>
            Hoy
          </button>
          <button
            disabled={!advancedReports}
            className={`rounded-md px-3 py-2 text-sm ${mode === "week" ? "bg-blue-600 text-white" : "bg-slate-800"} disabled:opacity-35`}
            onClick={() => advancedReports && setMode("week")}
          >
            Semana
          </button>
          <button
            disabled={!advancedReports}
            className={`rounded-md px-3 py-2 text-sm ${mode === "month" ? "bg-blue-600 text-white" : "bg-slate-800"} disabled:opacity-35`}
            onClick={() => advancedReports && setMode("month")}
          >
            Mes
          </button>
          <button
            disabled={!advancedReports}
            className={`rounded-md px-3 py-2 text-sm ${mode === "date" ? "bg-blue-600 text-white" : "bg-slate-800"} disabled:opacity-35`}
            onClick={() => advancedReports && setMode("date")}
          >
            Fecha
          </button>
          {mode === "date" && (
            <input
              className="rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm"
              type="date"
              value={specificDate}
              onChange={(e) => setSpecificDate(e.target.value)}
            />
          )}
          <button
            className="rounded-md bg-blue-700 px-3 py-2 text-sm font-semibold"
            onClick={() => financialService.exportLedgerCsv(ledger)}
          >
            Exportar CSV
          </button>
        </div>
        {!advancedReports && (
          <p className="mt-3 text-xs text-amber-200/85">
            Contabilidad en Starter usa únicamente el rango «Hoy».{" "}
            <Link className="text-blue-400 underline" to="/billing">
              Ampliá plan para semanas/meses históricos.
            </Link>
          </p>
        )}
      </section>

      {!summary && loading && <div className="h-32 animate-pulse rounded-2xl bg-slate-900" />}
      {summary && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {(
            [
              { label: "Venta Neta de Hoy", value: formatCurrency(Number(summary.netSales)), isPercent: false },
              { label: "COGS", value: formatCurrency(Number(summary.cogs)), isPercent: false },
              { label: "Utilidad Bruta", value: formatCurrency(Number(summary.grossProfit)), isPercent: false },
              { label: "Gastos", value: formatCurrency(Number(summary.expenses)), isPercent: false },
              { label: "Impuestos por Pagar", value: formatCurrency(Number(summary.taxCollected)), isPercent: false },
              {
                label: "Margen Promedio",
                value: `${summary.averageMarginPercent}%`,
                isPercent: true
              }
            ] as const satisfies ReadonlyArray<{ label: string; value: string; isPercent: boolean }>
          ).map(({ label, value, isPercent }, index) => (
            <motion.div key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.03 }}>
              <Card className="border border-slate-800 bg-slate-900/70">
                <Text>{label}</Text>
                <Metric className={`font-mono-premium ${isPercent ? "" : "tabular-nums"}`}>{value}</Metric>
              </Card>
            </motion.div>
          ))}
        </section>
      )}

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2 border border-slate-800 bg-slate-900/70">
        <Title>Profit & Loss</Title>
        {loading ? (
          <div className="mt-3 h-72 animate-pulse rounded-xl bg-slate-800/70" />
        ) : chartData.length === 0 ? (
          <EmptyState title="Sin movimientos contables" description="No hay asientos en el rango seleccionado." />
        ) : (
          <AreaChart
            className="mt-4 h-72"
            data={chartData}
            index="date"
            categories={["sales", "costs", "net"]}
            colors={["blue", "amber", "emerald"]}
            yAxisWidth={52}
          />
        )}
        </Card>
        <Card className="border border-slate-800 bg-slate-900/70">
          <Title>Estructura financiera</Title>
          <DonutChart className="mt-4" data={donutData} category="value" index="name" colors={["blue", "amber", "rose"]} />
        </Card>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h2 className="mb-2 text-lg font-semibold">Alertas de fuga de dinero</h2>
        {alerts.length === 0 && <EmptyState title="Sin alertas críticas" description="Los márgenes actuales están en zona segura." />}
        <div className="space-y-2">
          {alerts.map((alert) => (
            <article key={alert.productId} className="rounded-xl border border-slate-800 bg-slate-900 p-3">
              <p className="font-semibold">
                {alert.productName} - <span className={alert.severity === "critical" ? "text-red-400" : "text-amber-300"}>{alert.severity}</span>
              </p>
              <p className="text-sm text-slate-300">
                Venta: {formatCurrency(Number(alert.salePrice))} | Costo:{" "}
                {formatCurrency(Number(alert.costPrice))} | Margen: {alert.marginPercent}%
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
