import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "@/modules/auth/useAuth";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import { AdminPage } from "@/pages/admin/AdminPage";
import { AccountingDashboardPage } from "@/pages/accounting/AccountingDashboardPage";
import { BillingPage } from "@/pages/billing/BillingPage";
import { DownloadPage } from "@/pages/download/DownloadPage";
import { BranchesPage } from "@/pages/branches/BranchesPage";
import { CompanySettingsPage } from "@/pages/company-settings/CompanySettingsPage";
import { CobradoHoyPage } from "@/pages/cobrado-hoy/CobradoHoyPage";
import { HomePage } from "@/pages/home/HomePage";
import { HistoryPage } from "@/pages/history/HistoryPage";
import { InventoryPage } from "@/pages/inventory/InventoryPage";
import { AuthCallbackPage } from "@/pages/auth/AuthCallbackPage";
import { LoginPage } from "@/pages/login/LoginPage";
import { OnboardingBusinessPage } from "@/pages/onboarding-business/OnboardingBusinessPage";
import { PosPage } from "@/pages/pos/PosPage";
import { RegisterPage } from "@/pages/register/RegisterPage";
import { SalesHistoryPage } from "@/pages/admin/SalesHistoryPage";
import { PrinterSettingsPage } from "@/pages/settings/PrinterSettingsPage";
import { ShellLayout } from "@/shared/layout/ShellLayout";

function PrivateRoute({ children }: { children: JSX.Element }) {
  const { session, loading } = useAuth();
  if (loading) return <div className="p-6 text-white">Cargando...</div>;
  if (!session) return <Navigate to="/login" replace />;
  return children;
}

function PrivateTenantRoute({ children }: { children: JSX.Element }) {
  const { activeCompanyId, loading, memberships } = useCompany();
  if (loading) return <div className="p-6 text-white">Cargando empresa...</div>;
  if (!activeCompanyId) {
    if (memberships.length > 0) {
      return (
        <div className="mx-auto max-w-md p-6 text-amber-100">
          <p className="text-sm">
            No se restauró la empresa activa tras recargar. Probá de nuevo o volvé al inicio de sesión.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600"
              onClick={() => window.location.reload()}
            >
              Recargar
            </button>
            <Link
              className="rounded-md border border-slate-600 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
              to="/login"
            >
              Ir a login
            </Link>
          </div>
        </div>
      );
    }
    return <Navigate to="/onboarding-business" replace />;
  }
  return children;
}

function PrivateBranchRoute({ children }: { children: JSX.Element }) {
  const { activeBranchId, loading } = useBranch();
  if (loading) return <div className="p-6 text-white">Cargando sucursal...</div>;
  if (!activeBranchId) return <div className="p-6 text-amber-300">Sin sucursal asignada para este usuario.</div>;
  return children;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/download" element={<DownloadPage />} />
      <Route
        path="/onboarding-business"
        element={
          <PrivateRoute>
            <OnboardingBusinessPage />
          </PrivateRoute>
        }
      />
      <Route
        path="/pos"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <PrivateBranchRoute>
                <ShellLayout>
                  <PosPage />
                </ShellLayout>
              </PrivateBranchRoute>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/inventory"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <ShellLayout>
                <InventoryPage />
              </ShellLayout>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/sucursales"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <PrivateBranchRoute>
                <ShellLayout>
                  <BranchesPage />
                </ShellLayout>
              </PrivateBranchRoute>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/empresa"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <ShellLayout>
                <CompanySettingsPage />
              </ShellLayout>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/settings/impresora"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <ShellLayout>
                <PrinterSettingsPage />
              </ShellLayout>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/accounting"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <PrivateBranchRoute>
                <ShellLayout>
                  <AccountingDashboardPage />
                </ShellLayout>
              </PrivateBranchRoute>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/cobrado-hoy"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <PrivateBranchRoute>
                <ShellLayout>
                  <CobradoHoyPage />
                </ShellLayout>
              </PrivateBranchRoute>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route path="/reports" element={<Navigate to="/cobrado-hoy" replace />} />
      <Route
        path="/history"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <ShellLayout>
                <HistoryPage />
              </ShellLayout>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <ShellLayout>
                <AdminPage />
              </ShellLayout>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/admin/sales-history"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <PrivateBranchRoute>
                <ShellLayout>
                  <SalesHistoryPage />
                </ShellLayout>
              </PrivateBranchRoute>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route
        path="/billing"
        element={
          <PrivateRoute>
            <PrivateTenantRoute>
              <ShellLayout>
                <BillingPage />
              </ShellLayout>
            </PrivateTenantRoute>
          </PrivateRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
