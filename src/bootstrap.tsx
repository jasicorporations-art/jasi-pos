import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";
import { toast } from "sonner";
import { App } from "@/App";
import { AuthProvider } from "@/modules/auth/AuthProvider";
import { BranchProvider } from "@/modules/branch/BranchProvider";
import { CompanyProvider } from "@/modules/company/CompanyProvider";
import { CurrencyFormattingProvider } from "@/modules/currency/CurrencyFormattingProvider";
import { migrateLegacyLocalStorageSalesOnce } from "@/modules/local-db/legacyOfflineMigration";
import { syncManager } from "@/modules/sync/syncManager";
import { AppErrorBoundary } from "@/shared/components/AppErrorBoundary";
import { Toaster } from "sonner";

void migrateLegacyLocalStorageSalesOnce();
void syncManager.boot();

const isElectronDesktop = typeof window !== "undefined" && !!window.electronAPI?.isElectronDesktop;
const Router = isElectronDesktop ? HashRouter : BrowserRouter;

if (isElectronDesktop && window.electronAPI?.onUpdateAvailable) {
  window.electronAPI.onUpdateAvailable((info) => {
    toast.info(`Actualización disponible: v${info.version}`, {
      description: "Pedí el instalador al administrador o abrí /download en tu sitio para la última versión.",
      duration: 12_000
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Router>
      <AppErrorBoundary>
        <AuthProvider>
          <CompanyProvider>
            <CurrencyFormattingProvider>
              <BranchProvider>
                <App />
                <Toaster theme="dark" richColors position="top-right" />
              </BranchProvider>
            </CurrencyFormattingProvider>
          </CompanyProvider>
        </AuthProvider>
      </AppErrorBoundary>
    </Router>
  </React.StrictMode>
);
