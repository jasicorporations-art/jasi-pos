import { buildThermalReceiptDocumentHtml } from "@/modules/print/buildThermalReceiptDocument";
import { loadPrinterSettings } from "@/modules/print/printerSettingsStorage";
import type { ThermalReceiptModel } from "@/modules/print/thermalReceiptModel";
import { printThermalHtmlInIframe } from "@/modules/print/webPrintIframe";

export type ThermalPrintOutcome = {
  ok: boolean;
  mode: "electron-silent" | "web-iframe" | "skipped";
  message?: string;
};

export async function printThermalReceiptModel(
  model: ThermalReceiptModel,
  options?: { forceSilent?: boolean }
): Promise<ThermalPrintOutcome> {
  const html = buildThermalReceiptDocumentHtml(model);
  const settings = loadPrinterSettings();
  let silentElectron = settings.electronSilentPrint;
  if (options?.forceSilent === true) silentElectron = true;
  else if (options?.forceSilent === false) silentElectron = false;

  if (typeof window !== "undefined" && window.electronAPI?.printHtmlSilent) {
    await window.electronAPI.printHtmlSilent({
      html,
      silent: silentElectron
    });
    return { ok: true, mode: "electron-silent" };
  }

  await printThermalHtmlInIframe(html);
  return { ok: true, mode: "web-iframe" };
}
