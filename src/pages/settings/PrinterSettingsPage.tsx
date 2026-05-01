import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useReactToPrint } from "react-to-print";
import { coerceSupportedCurrencyCode } from "@/lib/currencyCatalog";
import { getDrawerPulse } from "@/modules/print/escpos";
import {
  defaultPrinterSettings,
  loadPrinterSettings,
  savePrinterSettings,
  type PrinterSettingsSnapshot
} from "@/modules/print/printerSettingsStorage";
import { printThermalReceiptModel } from "@/modules/print/thermalPrintOrchestrator";
import type { ThermalReceiptModel } from "@/modules/print/thermalReceiptModel";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import { ThermalReceipt } from "@/pages/print/ThermalReceipt";

function demoReceipt(input: {
  companyNameFallback: string;
  branchName?: string | undefined;
  currencyCode: string;
  paperWidthMm: 58 | 80;
}): ThermalReceiptModel {
  const ccy = coerceSupportedCurrencyCode(input.currencyCode);
  return {
    saleId: `TEST-${Date.now().toString(36).toUpperCase()}`,
    printedAtLabel: new Date().toLocaleString("es-DO"),
    companyName: input.companyNameFallback,
    companyRnc: "131-79346-9",
    branchName: input.branchName ?? "Sucursal demo",
    addressLine: "Av. República de Colombia · esq. Leopoldo Navarro",
    phoneLine: "809-412-8895",
    logoUrl: undefined,
    documentTitle: "TICKET DE ALINEADO · IMPRESORA",
    isFiscalReceipt: false,
    customer: null,
    items: [
      { qty: 2, description: "Leche Entera · 90 días fresco", unitPrice: 185, lineTotal: 370 },
      { qty: 1, description: 'Prueba código "ñ, € · RD$', unitPrice: 55.75, lineTotal: 55.75 }
    ],
    taxLines: [],
    grandTotal: 425.75,
    paymentMethodLabel: "Tarjeta (prueba térmica)",
    currencyCode: ccy,
    paperWidthMm: input.paperWidthMm
  };
}

export function PrinterSettingsPage() {
  const { activeCompanyId, memberships } = useCompany();
  const { activeBranchId, memberships: branches } = useBranch();
  const [settings, setSettings] = useState<PrinterSettingsSnapshot>(() => loadPrinterSettings());
  const reactPrintTargetRef = useRef<HTMLDivElement>(null);
  const [reactPrintTicket, setReactPrintTicket] = useState<ThermalReceiptModel | null>(null);

  const membership = memberships.find((m) => m.company_id === activeCompanyId);
  const branchName = branches.find((b) => b.branch_id === activeBranchId)?.branch.name;

  const baseDemo = useMemo(() => {
    if (!activeCompanyId) return null;
    const name = membership?.company.name ?? "JASI";
    const ccy = membership?.company.currency_code ?? "DOP";
    return demoReceipt({
      companyNameFallback: name,
      branchName,
      currencyCode: typeof ccy === "string" ? ccy : "DOP",
      paperWidthMm: settings.paperWidthMm
    });
  }, [activeCompanyId, membership, branchName, settings.paperWidthMm]);

  const [previewTicket, setPreviewTicket] = useState<ThermalReceiptModel | null>(null);

  useEffect(() => {
    setPreviewTicket(baseDemo);
  }, [baseDemo]);

  function persist(patch: Partial<PrinterSettingsSnapshot>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    savePrinterSettings(next);
  }

  const handleDemoReactToPrint = useReactToPrint({
    contentRef: reactPrintTargetRef,
    documentTitle: "jasi-prueba-teermica",
    pageStyle:
      "@page { size: auto; margin: 0; } @media print { html,body { margin:0!important;padding:0!important;background:#fff!important; } }",
    onAfterPrint: () => setReactPrintTicket(null),
    onPrintError: () => toast.error("react-to-print: error al imprimir.")
  });

  async function onTestThermalOrchestrator() {
    const model =
      previewTicket ??
      demoReceipt({
        companyNameFallback: membership?.company.name ?? "JASI",
        branchName,
        currencyCode: typeof membership?.company.currency_code === "string" ? membership.company.currency_code : "DOP",
        paperWidthMm: settings.paperWidthMm
      });
    if (!activeCompanyId) {
      toast.error("Seleccioná una empresa activa.");
      return;
    }
    try {
      await printThermalReceiptModel(model);
      toast.success(window.electronAPI?.printHtmlSilent ? "Ticket enviado al spool de Windows (silencioso)." : "Cola del navegador abierta.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error imprimiendo ticket");
    }
  }

  function onDemoReactLibrary() {
    const model =
      previewTicket ??
      demoReceipt({
        companyNameFallback: membership?.company.name ?? "JASI",
        branchName,
        currencyCode: typeof membership?.company.currency_code === "string" ? membership.company.currency_code : "DOP",
        paperWidthMm: settings.paperWidthMm
      });
    flushSync(() => setReactPrintTicket(model));
    queueMicrotask(() => handleDemoReactToPrint());
  }

  async function onOpenDrawerTcp() {
    const host = settings.drawerTcpHost.trim();
    if (!host) {
      toast.error("Indica la IP de la impresora (ESC/POS por red).");
      return;
    }
    try {
      if (window.electronAPI?.sendTcpBytes) {
        await window.electronAPI.sendTcpBytes({
          host,
          port: settings.drawerTcpPort,
          payload: [...getDrawerPulse(0)]
        });
        toast.success("Comando de gaveta enviado por TCP.");
      } else {
        toast.message("Pulso gaveta: disponible sólo en el escritorio JASI (Electron).", { duration: 6000 });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error abriendo gaveta");
    }
  }

  function resetSettings() {
    const d = defaultPrinterSettings();
    setSettings(d);
    savePrinterSettings(d);
    toast.message("Preferencias por defecto restauradas.", { duration: 3000 });
  }

  const displayTicket = previewTicket ?? baseDemo;

  const offscreenCls =
    settings.paperWidthMm === 58 ? "thermal-print-offscreen thermal-mount-58mm flex justify-center" : "thermal-print-offscreen flex justify-center";

  return (
    <div className="mx-auto max-w-3xl space-y-8 text-white">
      <section>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Printer className="h-8 w-8 text-emerald-400" />
          Impresión térmica
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          Tickets UTF-8 (RD$, €, caracteres españoles). Electron usa <strong className="text-slate-200">silent print</strong>{" "}
          hacia la impresora predeterminada del sistema cuando está activado. En el navegador, revisá opciones Avanzadas &gt;
          encabezados y pies (<strong>Márgenes ninguno</strong>) para minimizar papel desaprovechado.
        </p>
      </section>

      <section className="grid gap-5 rounded-xl border border-slate-800 bg-slate-900 p-6">
        <label className="grid gap-1 text-xs font-medium text-slate-400">
          Ancho papel
          <select
            className="rounded border border-slate-700 bg-slate-800 p-2 text-sm"
            value={settings.paperWidthMm}
            onChange={(e) => persist({ paperWidthMm: e.target.value === "58" ? 58 : 80 })}
          >
            <option value={80}>80 mm (estándar)</option>
            <option value={58}>58 mm (compacto)</option>
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={settings.electronSilentPrint}
            onChange={(e) => persist({ electronSilentPrint: e.target.checked })}
            disabled={!window.electronAPI?.printHtmlSilent}
          />
          Impresión silenciosa (<code className="text-xs text-slate-400">webContents.print</code> · escritorio)
        </label>

        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" checked={settings.autoPrintAfterSale} onChange={(e) => persist({ autoPrintAfterSale: e.target.checked })} />
          Auto‑imprimir al cobrar venta exitosa en POS
        </label>

        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" checked={settings.showTaxBreakdown} onChange={(e) => persist({ showTaxBreakdown: e.target.checked })} />
          Desglosar impuesto incluso desde el total (opcional POS)
        </label>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-xs font-medium text-slate-400">
            Leyenda fiscal (ITBIS/IVA)
            <input
              className="rounded border border-slate-700 bg-slate-800 p-2 text-sm"
              value={settings.taxLabel}
              onChange={(e) => persist({ taxLabel: e.target.value })}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-slate-400">
            Porcentaje estimado incluso en el total cobrado
            <input
              type="number"
              min={0}
              max={99}
              className="rounded border border-slate-700 bg-slate-800 p-2 text-sm"
              value={settings.taxPercentInclusive}
              onChange={(e) => persist({ taxPercentInclusive: Number(e.target.value) || 0 })}
            />
          </label>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950 p-5">
          <p className="mb-4 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Gaveta (ESC POS · RJ11 / puerto STAR)</p>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-1 text-xs font-medium text-slate-400">
              Dirección térmica
              <input
                placeholder="Ej. 192.168.0.245"
                className="rounded border border-slate-700 bg-slate-900 p-2 text-sm font-mono"
                value={settings.drawerTcpHost}
                onChange={(e) => persist({ drawerTcpHost: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-400">
              Puerto RAW
              <input
                type="number"
                className="rounded border border-slate-700 bg-slate-900 p-2 text-sm font-mono"
                value={settings.drawerTcpPort}
                onChange={(e) => persist({ drawerTcpPort: Number(e.target.value) || 9100 })}
              />
            </label>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void onTestThermalOrchestrator()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-40"
              disabled={!displayTicket}
            >
              Ticket de prueba (flujo JASI)
            </button>
            <button
              type="button"
              disabled={!displayTicket}
              onClick={onDemoReactLibrary}
              className="rounded-lg border border-emerald-800 bg-emerald-950/80 px-4 py-2 text-sm hover:bg-emerald-900 disabled:opacity-40"
            >
              react-to-print demo
            </button>
            <button type="button" onClick={() => void onOpenDrawerTcp()} className="rounded-lg border border-amber-800 px-4 py-2 text-sm hover:bg-amber-950/40">
              Abrir gaveta (pulso ESC/POS)
            </button>
            <button
              type="button"
              onClick={resetSettings}
              className="inline-flex items-center gap-1 text-sm text-slate-500 underline-offset-2 hover:text-slate-300"
            >
              <Trash2 className="h-4 w-4" /> Valores defecto
            </button>
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
            Gaveta: secuencia <code className="text-slate-400">ESC p</code>. USB directo necesita herramienta del fabricante; IP
            9100 es el caso más habitual en tiendas.
          </p>
        </div>
      </section>

      {/* react-to-print: nodo efímero (no visible hasta flush) */}
      <div ref={reactPrintTargetRef} className={offscreenCls} aria-hidden>
        {reactPrintTicket ? <ThermalReceipt {...reactPrintTicket} /> : null}
      </div>

      {displayTicket ? (
        <section className="thermal-print-preview-wrap">
          <ThermalReceipt {...displayTicket} />
        </section>
      ) : (
        <p className="text-sm text-slate-500">Elegí una empresa para cargar vista previa del ticket.</p>
      )}
    </div>
  );
}
