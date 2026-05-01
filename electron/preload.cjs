const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  isElectronDesktop: true,
  /** Impresión de documento térmico (HTML utf-8) en proceso nativo — silent típico en POS desktop. */
  printHtmlSilent: (opts) => ipcRenderer.invoke("electron-print-html", opts),
  /** Pulso ESC/POS (gaveta) hacia térmica de red (`host`: IP, `port`: 9100). */
  sendTcpBytes: (opts) => ipcRenderer.invoke("electron-send-tcp-bytes", opts),
  healthcheck: () => ipcRenderer.invoke("healthcheck"),
  getMeta: () => ipcRenderer.invoke("electron-meta"),
  readLocalSqlite: () => ipcRenderer.invoke("sqlite-read"),
  writeLocalSqlite: (data) => ipcRenderer.invoke("sqlite-write", data),
  onUpdateAvailable: (cb) => {
    const listener = (_e, info) => cb(info);
    ipcRenderer.on("jasi-update-available", listener);
    return () => ipcRenderer.removeListener("jasi-update-available", listener);
  }
});
