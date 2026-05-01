import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, LogOut, Search, Store } from "lucide-react";

import { CommandPalette } from "@/shared/components/CommandPalette";
import { useTodayCobradoTotal } from "@/shared/hooks/useTodayCobradoTotal";
import {
  readSidebarCollapsedInitial,
  SidebarMobileDrawer,
  SidebarMobileToggle,
  SidebarNavigation
} from "@/shared/layout/SidebarNavigation";

import { useAuth } from "@/modules/auth/useAuth";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";
import { PLAN_LABELS } from "@/modules/subscription/planConfig";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";

import { syncManager } from "@/modules/sync/syncManager";

function BranchBadgeCentro({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-sky-600/35 bg-gradient-to-r from-sky-950/90 to-[#0f172a]/95 px-3 py-1.5 shadow-md shadow-black/25 ring-1 ring-white/5">
      <Store className="h-3.5 w-3.5 shrink-0 text-sky-400/90" strokeWidth={1.75} />
      <span className="max-w-[10rem] truncate text-[11px] font-semibold tracking-tight text-sky-100 sm:max-w-[14rem]" title={name}>
        {name}
      </span>
      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-[1px] text-[9px] font-bold uppercase tracking-wider text-emerald-400/95">
        Activa
      </span>
    </div>
  );
}

function TopBarTrailing() {
  const { session, signOut } = useAuth();
  const { total, loading } = useTodayCobradoTotal();
  const { formatCurrency } = useCurrencyFormatting();
  const { snapshot, loading: planLoading } = usePlanLimits();

  const userLabel =
    typeof session?.user.user_metadata?.full_name === "string" && session.user.user_metadata.full_name.trim()
      ? session.user.user_metadata.full_name.trim()
      : (session?.user.email ?? "Usuario");

  const initials = userLabel
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("") || "?";

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
      <div
        className="rounded-xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950/85 to-[#0f172a]/90 px-3 py-2 shadow-inner shadow-black/25"
        title="Ventas sincronizadas en Supabase para hoy (sucursal activa)."
      >
        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-emerald-500/95">Cobrado hoy</p>
        <div className="mt-0.5 flex items-baseline gap-1">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" strokeWidth={1.75} />
          ) : (
            <span className="text-base font-bold tabular-nums tracking-tight text-emerald-100 sm:text-lg">{formatCurrency(total)}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-slate-700/85 bg-[#0f172a]/90 px-2 py-1.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-blue-700 text-[11px] font-bold text-white">
          {initials}
        </div>
        <div className="hidden min-w-0 max-w-[9rem] text-left xl:block">
          <p className="truncate text-[11px] font-semibold text-slate-100">{userLabel}</p>
          {!planLoading && snapshot && (
            <p className="truncate text-[9px] text-slate-500">{PLAN_LABELS[snapshot.planType]}</p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => signOut()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/55 px-2.5 py-2 text-[11px] font-semibold text-red-200 transition hover:bg-red-900/55"
      >
        <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span className="hidden sm:inline">Salir</span>
      </button>
    </div>
  );
}

function SidebarFooterSelectors({ collapsed }: { collapsed: boolean }) {
  const { memberships, activeCompanyId, setActiveCompanyId } = useCompany();
  const { memberships: branchMemberships, activeBranchId, setActiveBranchId } = useBranch();
  const { snapshot, loading } = usePlanLimits();

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2 py-1">
        <Link
          to="/empresa"
          className="rounded-lg bg-slate-800/70 p-2 text-[10px] font-semibold text-sky-400 hover:bg-slate-700"
          title="Empresa y ajustes"
        >
          E
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Empresa</p>
        <select
          className="w-full rounded-lg border border-slate-600/80 bg-slate-950/70 px-2 py-2 text-[12px] text-slate-100"
          value={activeCompanyId ?? ""}
          onChange={(e) => setActiveCompanyId(e.target.value)}
        >
          {memberships.map((m) => (
            <option key={m.company_id} value={m.company_id}>
              {m.company.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Sucursal</p>
        <select
          className="w-full rounded-lg border border-slate-600/80 bg-slate-950/70 px-2 py-2 text-[12px] text-slate-100"
          value={activeBranchId ?? ""}
          onChange={(e) => setActiveBranchId(e.target.value)}
        >
          {branchMemberships.map((m) => (
            <option key={m.branch_id} value={m.branch_id}>
              {m.branch.name}
            </option>
          ))}
        </select>
      </div>
      <Link
        to="/billing"
        className="block rounded-lg border border-blue-900/35 bg-blue-950/35 px-2 py-2 text-center text-[11px] font-semibold text-blue-300 hover:border-blue-500/35 hover:bg-blue-950/55"
      >
        {loading || !snapshot ? "Plan …" : `Plan · ${PLAN_LABELS[snapshot.planType]}`}
      </Link>
    </div>
  );
}

export function ShellLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsedInitial);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { activeCompanyId } = useCompany();
  const { memberships: branchMemberships, activeBranchId } = useBranch();

  const activeBranchLabel = branchMemberships.find((b) => b.branch_id === activeBranchId)?.branch.name ?? "Sucursal";

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!activeCompanyId || !activeBranchId) {
      syncManager.stop();
      return;
    }
    syncManager.start(activeCompanyId, activeBranchId);
    return () => syncManager.stop();
  }, [activeCompanyId, activeBranchId]);

  return (
    <div className="min-h-screen max-w-[100vw] overflow-x-hidden bg-slate-950 text-slate-100 [--topbar-h:3.5rem]">
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <SidebarMobileDrawer mobileOpen={mobileNavOpen} onMobileOpenChange={setMobileNavOpen} footerSlot={<SidebarFooterSelectors collapsed={false} />} />

      <div className="flex min-h-screen">
        <SidebarNavigation
          variant="desktop"
          collapsed={sidebarCollapsed}
          onCollapsedChange={setSidebarCollapsed}
          mobileOpen={mobileNavOpen}
          onMobileOpenChange={setMobileNavOpen}
          footerSlot={<SidebarFooterSelectors collapsed={sidebarCollapsed} />}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 shrink-0 border-b border-slate-800/90 bg-[#0f172a]/92 backdrop-blur-md supports-[backdrop-filter]:bg-[#0f172a]/88">
            <div className="relative mx-auto flex w-full max-w-[1600px] flex-col gap-2 px-2 py-2 sm:px-4 lg:h-14 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:py-0 xl:px-6">
              <div className="order-1 flex min-w-0 flex-1 items-center gap-2">
                <SidebarMobileToggle onClick={() => setMobileNavOpen(true)} />
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="group flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-700/90 bg-slate-900/85 px-2.5 py-2 text-left shadow-sm transition hover:border-slate-600 hover:bg-slate-900 sm:px-3 lg:max-w-md xl:max-w-xl"
                >
                  <Search className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-slate-400" strokeWidth={1.75} />
                  <span className="min-w-0 truncate text-[12px] text-slate-500 sm:text-[13px]">Buscar…</span>
                  <kbd className="ml-auto hidden shrink-0 rounded border border-slate-600 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 xl:inline">
                    Ctrl+K
                  </kbd>
                </button>
              </div>

              <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 lg:block">
                <div className="pointer-events-auto">
                  <BranchBadgeCentro name={activeBranchLabel} />
                </div>
              </div>

              <div className="order-2 flex justify-center lg:hidden">
                <BranchBadgeCentro name={activeBranchLabel} />
              </div>

              <div className="order-3 flex justify-center lg:order-3 lg:flex-1 lg:justify-end">
                <TopBarTrailing />
              </div>
            </div>
          </header>

          <main className="relative mx-auto min-h-[calc(100dvh-11rem)] w-full max-w-[min(100vw,1600px)] flex-1 overflow-x-hidden p-4 sm:min-h-[calc(100dvh-9.5rem)] sm:p-6 md:p-8 lg:min-h-[calc(100dvh-var(--topbar-h))]">
            <AnimatePresence mode="wait">
              <motion.div
                key={pathname}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
  );
}
