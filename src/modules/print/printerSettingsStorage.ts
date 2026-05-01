const STORAGE_KEY = "jasi_printer_settings_v1";

export type PrinterSettingsSnapshot = {
  paperWidthMm: 58 | 80;
  /** En app Electron: enviar ticket sin cuadro de impresión. */
  electronSilentPrint: boolean;
  /** Tras cerrar cobro exitoso en POS. */
  autoPrintAfterSale: boolean;
  /** Mostrar desglose de impuesto incluso cuando el POS no lleva tasas por ítem (ITBIS/IVA incluido). */
  showTaxBreakdown: boolean;
  taxLabel: string;
  /** Porcentaje respecto del total cuando el precio YA incluye el impuesto (ej. República Dominicana 18). */
  taxPercentInclusive: number;
  /** IP de impresora térmica en red para pulso ESC/POS (puerto típico raw 9100). */
  drawerTcpHost: string;
  drawerTcpPort: number;
};

export const defaultPrinterSettings = (): PrinterSettingsSnapshot => ({
  paperWidthMm: 80,
  electronSilentPrint: true,
  autoPrintAfterSale: false,
  showTaxBreakdown: false,
  taxLabel: "ITBIS / IVA (incl.)",
  taxPercentInclusive: 18,
  drawerTcpHost: "",
  drawerTcpPort: 9100
});

export function loadPrinterSettings(): PrinterSettingsSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPrinterSettings();
    const o = JSON.parse(raw) as Partial<PrinterSettingsSnapshot>;
    return {
      ...defaultPrinterSettings(),
      ...o,
      paperWidthMm: o.paperWidthMm === 58 ? 58 : 80,
      drawerTcpPort: typeof o.drawerTcpPort === "number" && Number.isFinite(o.drawerTcpPort) ? o.drawerTcpPort : 9100
    };
  } catch {
    return defaultPrinterSettings();
  }
}

export function savePrinterSettings(s: PrinterSettingsSnapshot): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}
