/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DESKTOP_WIN_URL?: string;
  readonly VITE_DESKTOP_MAC_DMG_URL?: string;
  readonly VITE_DESKTOP_MAC_ZIP_URL?: string;
  readonly VITE_DESKTOP_RELEASES_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.wasm?url" {
  const url: string;
  export default url;
}

declare module "*?raw" {
  const src: string;
  export default src;
}

declare global {
  interface Window {
    electronAPI?: {
      isElectronDesktop?: boolean;
      healthcheck?: () => Promise<string>;
      getMeta?: () => Promise<{
        isPackaged: boolean;
        userData: string;
        localDataDir: string;
        sqlitePath: string;
        appVersion: string;
      }>;
      readLocalSqlite?: () => Promise<ArrayBuffer | Uint8Array | { type: string; data: number[] } | null>;
      writeLocalSqlite?: (data: Uint8Array) => Promise<void>;
      onUpdateAvailable?: (cb: (info: { version: string; releaseDate?: string }) => void) => () => void;
      /** HTML completo UTF-8 (ticket térmico). `silent=false` muestra cuadro de impresión del SO. */
      printHtmlSilent?: (opts: { html: string; silent?: boolean; deviceName?: string }) => Promise<{ ok: boolean }>;
      sendTcpBytes?: (opts: { host: string; port: number; payload: number[] }) => Promise<{
        ok: boolean;
        bytesSent?: number;
      }>;
    };
  }
}

export {};
