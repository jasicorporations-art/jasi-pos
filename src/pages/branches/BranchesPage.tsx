import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { getSalesReportingRange, type SalesRangeMode } from "@/lib/salesReportingRange";
import { logAuditEvent } from "@/modules/audit/auditService";
import { useAuth } from "@/modules/auth/useAuth";
import { branchAnalyticsRepository, type BranchSalesSummaryRow } from "@/modules/branch/branchAnalyticsRepository";
import { useBranch } from "@/modules/branch/useBranch";
import { branchRepository } from "@/modules/branch/branchRepository";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";
import { UpgradeLimitModal } from "@/modules/subscription/UpgradeLimitModal";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";

const BUSINESS_TYPES = [
  { value: "general", label: "General" },
  { value: "supermercado", label: "Supermercado" },
  { value: "ferreteria", label: "Ferretería" },
  { value: "repuestos", label: "Repuestos" },
  { value: "ropa", label: "Ropa" }
];

export function BranchesPage() {
  const { session } = useAuth();
  const { formatCurrency } = useCurrencyFormatting();
  const { memberships: companyMemberships, activeCompanyId } = useCompany();
  const { memberships: branchMemberships, refreshBranches } = useBranch();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [businessType, setBusinessType] = useState("general");
  const [saving, setSaving] = useState(false);
  const { snapshot, canAddBranch, refresh, advancedReports } = usePlanLimits();
  const [limitModal, setLimitModal] = useState(false);
  const [rangeMode, setRangeMode] = useState<SalesRangeMode>("today");
  const [pickedDate, setPickedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summaryRows, setSummaryRows] = useState<BranchSalesSummaryRow[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const companyRole = useMemo(
    () => companyMemberships.find((m) => m.company_id === activeCompanyId)?.role,
    [companyMemberships, activeCompanyId]
  );

  const isCompanyAdmin = companyRole === "admin";
  const canViewBranchRevenue = useMemo(() => {
    const r = companyRole ?? "";
    return r === "owner" || r === "admin" || r === "supervisor";
  }, [companyRole]);

  useEffect(() => {
    if (!advancedReports && rangeMode !== "today") {
      setRangeMode("today");
      toast.message('Plan Starter: solo “Hoy”. Rangos más amplios en bronze o plata desde “Planes”.', {
        action: {
          label: "Ver planes",
          onClick: () => {
            window.location.href = "/billing";
          }
        }
      });
    }
  }, [advancedReports, rangeMode]);

  useEffect(() => {
    if (!activeCompanyId || !canViewBranchRevenue) return;
    let cancelled = false;
    (async () => {
      setLoadingSummary(true);
      try {
        const { from, to } = getSalesReportingRange(rangeMode, pickedDate);
        const rows = await branchAnalyticsRepository.summarizeBranchSales({
          companyId: activeCompanyId,
          from,
          to
        });
        if (!cancelled) setSummaryRows(rows);
      } catch (e) {
        if (!cancelled) {
          setSummaryRows([]);
          toast.error(e instanceof Error ? e.message : "No se pudo cargar el resumen por sucursal");
        }
      } finally {
        if (!cancelled) setLoadingSummary(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, canViewBranchRevenue, rangeMode, pickedDate]);

  const summaryGrandTotal = useMemo(() => summaryRows.reduce((acc, row) => acc + row.gross_total, 0), [summaryRows]);
  const summaryGrandCount = useMemo(() => summaryRows.reduce((acc, row) => acc + row.sale_count, 0), [summaryRows]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activeCompanyId || !session?.user.id) return;
    if (!isCompanyAdmin) {
      toast.error("Solo administradores pueden crear sucursales");
      return;
    }
    if (!canAddBranch) {
      setLimitModal(true);
      return;
    }
    setSaving(true);
    try {
      const id = await branchRepository.createBranch(activeCompanyId, {
        name,
        code,
        businessType
      });
      await refreshBranches(id);
      void logAuditEvent({
        actorUserId: session.user.id,
        action: "branch.created",
        entityType: "branches",
        entityId: id,
        companyId: activeCompanyId,
        branchId: id,
        metadata: { name: name.trim(), code: code.trim(), business_type: businessType }
      });
      toast.success(`Sucursal creada: ${name.trim()}`);
      setName("");
      setCode("");
      setBusinessType("general");
      void refresh();
    } catch (e) {
      const msg = e && typeof e === "object" && "message" in e ? String((e as Error).message) : "No se pudo crear";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 text-white">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Sucursales</h1>
        <p className="mt-1 text-sm text-slate-400">
          Administra ubicaciones donde operás. Solo administradores pueden agregar nuevas sucursales; quedás asignado
          como responsable (<span className="font-mono text-slate-300">manager</span>) en cada una que creés.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <h2 className="text-lg font-medium text-slate-100">Sucursales con acceso</h2>
        <p className="mt-1 text-sm text-slate-500">
          Listado según tus asignaciones. Si necesitás acceso a otra sucursal, pedilo a un administrador.
        </p>
        <ul className="mt-4 space-y-3">
          {branchMemberships.length === 0 && <li className="text-sm text-slate-400">Sin sucursales asignadas.</li>}
          {branchMemberships.map((m) => (
            <li
              key={m.branch_id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3"
            >
              <div>
                <p className="font-medium">{m.branch.name}</p>
                <p className="text-xs text-slate-500">
                  Código <span className="font-mono text-slate-400">{m.branch.code}</span> · Rol{" "}
                  <span className="uppercase text-slate-400">{m.role}</span>
                </p>
                <p className="mt-1 text-[11px] uppercase tracking-wide text-slate-600">
                  Giro: {m.branch.business_type}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {canViewBranchRevenue && (
        <section className="rounded-2xl border border-emerald-900/35 bg-emerald-950/15 p-6">
          <h2 className="text-lg font-medium text-emerald-50">Ventas por sucursal</h2>
          <p className="mt-1 text-sm text-emerald-100/65">
            Total facturado y cantidad de ventas en todas las ubicaciones de la empresa (solo owner / administrador /
            supervisor ven este resumen).
          </p>
          {snapshot?.planType === "starter" && (
            <p className="mt-2 text-xs text-amber-200/90">
              Plan Starter muestra sólo ventas del día. Rangos ampliables desde{" "}
              <Link className="underline" to="/billing">
                Planes y facturación
              </Link>
              .
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={`rounded-lg px-3 py-2 text-sm ${rangeMode === "today" ? "bg-emerald-600 text-white" : "border border-emerald-800/60 bg-slate-950/40 text-emerald-100"}`}
              onClick={() => setRangeMode("today")}
            >
              Hoy
            </button>
            <button
              type="button"
              disabled={!advancedReports}
              title={advancedReports ? "" : "Incluye bronces o superior"}
              className={`rounded-lg px-3 py-2 text-sm disabled:opacity-40 ${rangeMode === "week" ? "bg-emerald-600 text-white" : "border border-emerald-800/60 bg-slate-950/40 text-emerald-100"}`}
              onClick={() => advancedReports && setRangeMode("week")}
            >
              Semana
            </button>
            <button
              type="button"
              disabled={!advancedReports}
              className={`rounded-lg px-3 py-2 text-sm disabled:opacity-40 ${rangeMode === "month" ? "bg-emerald-600 text-white" : "border border-emerald-800/60 bg-slate-950/40 text-emerald-100"}`}
              onClick={() => advancedReports && setRangeMode("month")}
            >
              Mes
            </button>
            <button
              type="button"
              disabled={!advancedReports}
              className={`rounded-lg px-3 py-2 text-sm disabled:opacity-40 ${rangeMode === "date" ? "bg-emerald-600 text-white" : "border border-emerald-800/60 bg-slate-950/40 text-emerald-100"}`}
              onClick={() => advancedReports && setRangeMode("date")}
            >
              Una fecha
            </button>
            {rangeMode === "date" && advancedReports && (
              <input
                type="date"
                value={pickedDate}
                onChange={(e) => setPickedDate(e.target.value)}
                className="rounded-lg border border-emerald-800/50 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            )}
          </div>

          <div className="mt-6 overflow-x-auto rounded-xl border border-emerald-900/30 bg-slate-950/60">
            {loadingSummary && <p className="p-4 text-sm text-slate-400">Cargando totales…</p>}
            {!loadingSummary && (
              <table className="min-w-full text-left text-sm text-slate-200">
                <thead className="border-b border-slate-700/80 bg-slate-900/90 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Sucursal</th>
                    <th className="px-4 py-3 font-medium">Código</th>
                    <th className="px-4 py-3 text-right font-medium">Ventas</th>
                    <th className="px-4 py-3 text-right font-medium">Total generado</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.length === 0 && (
                    <tr>
                      <td className="px-4 py-8 text-center text-slate-500" colSpan={4}>
                        Sin sucursales o sin datos en el período.
                      </td>
                    </tr>
                  )}
                  {summaryRows.map((row) => (
                    <tr key={row.branch_id} className="border-b border-slate-800/80 last:border-0">
                      <td className="px-4 py-3 font-medium text-white">{row.branch_name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-400">{row.branch_code}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{row.sale_count}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-200">
                        {formatCurrency(row.gross_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {summaryRows.length > 0 && (
                  <tfoot className="border-t-2 border-emerald-900/40 bg-slate-900/95">
                    <tr>
                      <td className="px-4 py-3 font-semibold text-emerald-100" colSpan={2}>
                        Total empresa ({summaryRows.length} sucursales)
                      </td>
                      <td className="px-4 py-3 text-right text-base font-semibold tabular-nums text-white">
                        {summaryGrandCount}
                      </td>
                      <td className="px-4 py-3 text-right text-base font-semibold tabular-nums text-emerald-300">
                        {formatCurrency(summaryGrandTotal)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            )}
          </div>
        </section>
      )}

      {isCompanyAdmin && (
        <section className="rounded-2xl border border-[color:var(--jasi-blue)]/25 bg-blue-950/20 p-6">
          <h2 className="text-lg font-medium text-blue-50">Nueva sucursal</h2>
          <p className="mt-1 text-sm text-blue-100/70">
            Código corto único por empresa (se normaliza en mayúsculas). Ej. <kbd className="rounded bg-blue-950 px-1 py-0.5 font-mono text-xs">NORTE</kbd>,{" "}
            <kbd className="rounded bg-blue-950 px-1 py-0.5 font-mono text-xs">SUC-PN</kbd>.
          </p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="text-slate-400">Nombre visible</span>
                <input
                  required
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-[color:var(--jasi-blue)]"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Sucursal Norte"
                  maxLength={120}
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">Código interno</span>
                <input
                  required
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100 outline-none focus:border-[color:var(--jasi-blue)]"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="NORTE"
                  maxLength={32}
                  pattern="[A-Za-z0-9_-]+"
                  title="Letras, números, guiones"
                />
              </label>
            </div>
            <label className="block text-sm">
              <span className="text-slate-400">Giro del negocio (esta sucursal)</span>
              <select
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-[color:var(--jasi-blue)]"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
              >
                {BUSINESS_TYPES.map((bt) => (
                  <option key={bt.value} value={bt.value}>
                    {bt.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={saving || !name.trim() || !code.trim()}
              className="rounded-lg bg-[color:var(--jasi-blue)] px-5 py-2.5 text-sm font-medium text-white transition hover:opacity-95 disabled:pointer-events-none disabled:opacity-40"
            >
              {saving ? "Creando…" : "Crear sucursal"}
            </button>
          </form>
        </section>
      )}

      {!isCompanyAdmin && (
        <section className="rounded-2xl border border-amber-900/40 bg-amber-950/20 p-4 text-sm text-amber-100/85">
          Tu rol en esta empresa no incluye alta de sucursales. Solo lectura del listado superior.
        </section>
      )}

      {snapshot && (
        <UpgradeLimitModal
          open={limitModal}
          onOpenChange={setLimitModal}
          currentPlan={snapshot.planType}
          recommendedPlan={snapshot.planType === "starter" ? "bronze" : "silver"}
          title="Tu plan no permite más sucursales"
          description="Para operar más locales en paralelo, pasá al plan Bronce (hasta varias ubicaciones) o Plata sin límite de sucursales."
        />
      )}
    </div>
  );
}
