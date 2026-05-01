/** Impresión en navegador sin react-to-print: documento térmico aislado en iframe. */

export function printThermalHtmlInIframe(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const iframe = document.createElement("iframe");
      iframe.setAttribute("title", "JASI print");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.opacity = "0";
      iframe.style.pointerEvents = "none";
      document.body.appendChild(iframe);
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win || !doc) {
        document.body.removeChild(iframe);
        reject(new Error("No se pudo crear el iframe de impresión"));
        return;
      }
      doc.open();
      doc.write(html);
      doc.close();
      const cleanup = () => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      };
      const runPrint = () => {
        win.focus();
        try {
          win.print();
        } finally {
          setTimeout(cleanup, 800);
        }
        resolve();
      };
      if (win.document.readyState === "complete") {
        setTimeout(runPrint, 100);
      } else {
        win.addEventListener("load", () => setTimeout(runPrint, 120), { once: true });
      }
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}
