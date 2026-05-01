import { useCallback, useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { coerceSupportedCurrencyCode } from "@/lib/currencyCatalog";
import { formatCurrency } from "@/lib/formatCurrency";
import { loadPrinterSettings } from "@/modules/print/printerSettingsStorage";
import { printThermalReceiptModel } from "@/modules/print/thermalPrintOrchestrator";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import {
  fetchSalesHistoryRows,
  fetchStoredSaleDetailForReprint,
  type SalesHistoryFilters
} from "@/modules/sales/salesHistoryRepository";
import { mapStoredSaleToThermalReceipt } from "@/modules/sales/mapStoredSaleToThermalReceipt";
import type { ReceiptLayoutContext } from "@/modules/sales/salesHistoryTypes";

function shortCashierLabel(id: string): string {
  const n = id.replace(/-/g, "");
  if (n.length <= 12) return id;
  return `${id.slice(0, 8)}…`;
}

export function SalesHistoryPage() {
  const { activeCompanyId, memberships } = useCompany();
  const { activeBranchId, memberships: branchMemberships } = useBranch();
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  const [facturaCodigo, setFacturaCodigo] = useState("");
  const [clienteQ, setClienteQ] = useState("");
  const [cajeroQ, setCajeroQ] = useState("");

  const [rows, setRows] = useState<Awaited<ReturnType<typeof fetchSalesHistoryRows>>>([]);
  const [loading, setLoading] = useState(false);
  const [printingId, setPrintingId] = useState<string | null>(null);

  const receiptCtx = useMemo((): ReceiptLayoutContext | null => {
    if (!activeCompanyId || !activeBranchId) return null;
    const m = memberships.find((mem) => mem.company_id === activeCompanyId);
    const row = m?.company;
    const branchNameRow = branchMemberships.find((b) => b.branch_id === activeBranchId)?.branch.name;
    const paper = loadPrinterSettings().paperWidthMm;
    return {
      companyName: row?.name ?? "JASI",
      companyRnc: typeof row?.rnc === "string" ? row.rnc : null,
      addressLine: typeof row?.address === "string" ? row.address : null,
      phoneLine: typeof row?.phone === "string" ? row.phone : null,
      branchName: branchNameRow ?? undefined,
      logoUrl: undefined,
      paperWidthMm: paper === 58 ? 58 : 80
    };
  }, [activeCompanyId, activeBranchId, memberships, branchMemberships]);

  const load = useCallback(async () => {
    if (!activeCompanyId || !activeBranchId) return;
    const filters: SalesHistoryFilters = {
      dateFrom: fechaDesde.trim() || null,
      dateTo: fechaHasta.trim() || null,
      invoiceIdQuery: facturaCodigo.trim(),
      clienteQuery: clienteQ.trim(),
      cajeroQuery: cajeroQ.trim()
    };
    setLoading(true);
    try {
      const data = await fetchSalesHistoryRows(activeCompanyId, activeBranchId, filters);
      setRows(data);
    } catch {
      toast.error("No se pudo cargar el historial de ventas");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [activeCompanyId, activeBranchId, fechaDesde, fechaHasta, facturaCodigo, clienteQ, cajeroQ]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleReprint(saleId: string) {
    if (!activeCompanyId || !activeBranchId || !receiptCtx) {
      toast.error("Seleccioná empresa y sucursal");
      return;
    }
    setPrintingId(saleId);
    try {
      const detail = await fetchStoredSaleDetailForReprint(saleId, activeCompanyId, activeBranchId);
      if (!detail) {
        toast.error("No se encontró la venta o está en otra sucursal.");
        return;
      }
      if (!detail.saleItems?.length) {
        toast.warning("Sin líneas de venta registradas para reimprimir.");
        return;
      }
      const model = mapStoredSaleToThermalReceipt(detail, receiptCtx);
      await printThermalReceiptModel(model, {
        forceSilent: typeof window !== "undefined" && !!window.electronAPI?.printHtmlSilent
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falló la impresión");
    } finally {
      setPrintingId(null);
    }
  }

  function rowFmt(rowTotal: number, code: string | null) {
    const ccy = coerceSupportedCurrencyCode(code ?? undefined);
    return formatCurrency(rowTotal, ccy);
  }

  return (
    <div className="space-y-6 text-slate-100">
      <div>
        <h1 className="font-semibold tracking-tight [font-size:var(--jasi-text-title,1.25rem)]">Historial de ventas</h1>
        <p className="mt-1 text-sm text-slate-400">
          Re-imprimir recibos con datos congelados al momento de la venta. Pie con marca RE-IMPRESIÓN / DUPLICADO.
        </p>
      </div>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 md:p-6">
        <label className="block text-xs font-medium uppercase tracking-wide text-slate-400">
          Búsqueda rápida por código de venta / factura (ID)
        </label>
        <input
          value={facturaCodigo}
          onChange={(e) => setFacturaCodigo(e.target.value)}
          placeholder="Ej. pega UUID completo o las primeras cifras"
          className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-blue-600"
          autoCapitalize="off"
          spellCheck={false}
        />
        <p className="mt-1 text-xs text-slate-500">Coincide con fragmentos del UUID (ignora guiones).</p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="text-xs uppercase text-slate-500">Desde</span>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-sm"
            />
          </div>
          <div>
            <span className="text-xs uppercase text-slate-500">Hasta</span>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-sm"
            />
          </div>
          <div>
            <span className="text-xs uppercase text-slate-500">Cliente</span>
            <input
              value={clienteQ}
              onChange={(e) => setClienteQ(e.target.value)}
              placeholder="Nombre o ID cliente"
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-sm outline-none placeholder:text-slate-600"
            />
          </div>
          <div>
            <span className="text-xs uppercase text-slate-500">Cajero (UUID fragmento)</span>
            <input
              value={cajeroQ}
              onChange={(e) => setCajeroQ(e.target.value)}
              placeholder="Ej. cashier id..."
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-sm outline-none placeholder:text-slate-600"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-11 touch-manipulation rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
          >
            Aplicar filtros
          </button>
          <button
            type="button"
            onClick={() => {
              setFechaDesde("");
              setFechaHasta("");
              setFacturaCodigo("");
              setClienteQ("");
              setCajeroQ("");
            }}
            className="min-h-11 touch-manipulation rounded-md border border-slate-600 px-4 py-2.5 text-sm hover:bg-slate-800"
          >
            Limpiar
          </button>
          {loading && <span className="py-2 text-xs text-slate-500">Cargando…</span>}
        </div>
      </section>

      <div className="space-y-3 lg:hidden">
        {rows.length === 0 && !loading ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/60 py-12 text-center text-sm text-slate-500">
            Sin resultados para los filtros actuales.
          </p>
        ) : (
          rows.map((r) => (
            <article key={r.id} className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-[11px] text-slate-500" title={r.id}>{r.id}</p>
                  <p className="mt-1 text-xs text-slate-400">{new Date(r.createdAt).toLocaleString("es-DO")}</p>
                </div>
                <span className="shrink-0 rounded-full border border-slate-700 px-2 py-0.5 text-xs">
                  {r.invoiceType === "factura_fiscal" ? "Fiscal" : "Ticket"}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-200">{rowFmt(r.total, r.currencyCode)}</p>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{r.customerLabel ?? "Sin cliente"}</p>
              <p className="mt-1 font-mono text-[10px] text-slate-500">Cajero: {shortCashierLabel(r.cashierId)}</p>
              <button
                type="button"
                aria-label={`Re-imprimir venta ${r.id}`}
                disabled={printingId === r.id}
                onClick={() => void handleReprint(r.id)}
                className="mt-4 inline-flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-lg border border-slate-600 bg-slate-800 py-2.5 text-sm font-medium text-slate-100 hover:border-blue-600 hover:bg-slate-700 disabled:pointer-events-none disabled:opacity-40"
              >
                <Printer className="h-4 w-4" />
                Re-imprimir
              </button>
            </article>
          ))
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-800 lg:block">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="bg-slate-900/95 text-xs uppercase text-slate-500">
            <tr>
              <th className="border-b border-slate-800 px-3 py-2">Factura / ID</th>
              <th className="border-b border-slate-800 px-3 py-2">Fecha</th>
              <th className="border-b border-slate-800 px-3 py-2">Cliente</th>
              <th className="border-b border-slate-800 px-3 py-2">Cajero</th>
              <th className="border-b border-slate-800 px-3 py-2">Tipo</th>
              <th className="border-b border-slate-800 px-3 py-2">Total</th>
              <th className="border-b border-slate-800 px-3 py-2 text-center">Re-imprimir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {rows.length === 0 && !loading ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                  Sin resultados para los filtros actuales.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-900/50">
                  <td className="px-3 py-2 font-mono text-xs">{r.id}</td>
                  <td className="px-3 py-2 text-slate-300">{new Date(r.createdAt).toLocaleString("es-DO")}</td>
                  <td className="max-w-[12rem] truncate px-3 py-2 text-slate-300" title={r.customerLabel ?? ""}>
                    {r.customerLabel ?? "—"}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-400" title={r.cashierId}>
                    {shortCashierLabel(r.cashierId)}
                  </td>
                  <td className="px-3 py-2">
                    <span className="rounded-full border border-slate-700 px-2 py-0.5 text-xs">
                      {r.invoiceType === "factura_fiscal" ? "Fiscal" : "Ticket"}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium">{rowFmt(r.total, r.currencyCode)}</td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      aria-label={`Re-imprimir venta ${r.id}`}
                      disabled={printingId === r.id}
                      onClick={() => void handleReprint(r.id)}
                      className="inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-md border border-slate-700 bg-slate-800 p-2 text-slate-200 hover:border-blue-600 hover:bg-slate-700 disabled:opacity-40"
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        Los datos muestran la copia guardada localmente cuando existía y se complementan con el servidor cuando hay
        conexión. En escritorio Electron, la impresión usa modo silenciado cuando está configurado en la app.
      </p>
    </div>
  );
}
