import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ThermalReceiptModel } from "@/modules/print/thermalReceiptModel";
import { ThermalReceipt } from "@/pages/print/ThermalReceipt";
import thermalEmbeddedCss from "@/styles/thermal-print.css?raw";

export function buildThermalReceiptDocumentHtml(model: ThermalReceiptModel): string {
  const markup = renderToStaticMarkup(createElement(ThermalReceipt, model));
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"/><meta http-equiv="content-type" content="text/html; charset=utf-8"/><style>${thermalEmbeddedCss}</style></head><body style="margin:0;background:#fff">${markup}</body></html>`;
}
