import { NavLink } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Landmark,
  Menu,
  Package,
  Printer,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  X
} from "lucide-react";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";

const STORAGE_KEY = "jasi_sidebar_collapsed";

export const SIDEBAR_EXPANDED_W = 260;
export const SIDEBAR_COLLAPSED_W = 72;

type NavItem = { to: string; label: string; icon: LucideIcon };

type NavSection = { title: string; items: NavItem[] };

const SECTIONS: NavSection[] = [
  {
    title: "Operaciones",
    items: [
      { to: "/pos", label: "POS", icon: ShoppingCart },
      { to: "/admin/sales-history", label: "Historial de Ventas", icon: Receipt }
    ]
  },
  {
    title: "Gestión",
    items: [
      { to: "/inventory", label: "Inventario", icon: Package },
      { to: "/accounting", label: "Contabilidad", icon: Landmark },
      { to: "/cobrado-hoy", label: "Ventas históricas", icon: BarChart3 }
    ]
  },
  {
    title: "Configuración",
    items: [
      { to: "/empresa", label: "Mi negocio", icon: Settings },
      { to: "/sucursales", label: "Sucursales", icon: Store },
      { to: "/settings/impresora", label: "Impresora", icon: Printer }
    ]
  },
  {
    title: "Cuenta",
    items: [
      { to: "/download", label: "Descarga escritorio", icon: Download },
      { to: "/billing", label: "Planes y suscripción", icon: CreditCard },
      { to: "/admin", label: "Admin", icon: ShieldCheck }
    ]
  }
];

export function SidebarNavigation({
  collapsed,
  onCollapsedChange,
  mobileOpen,
  onMobileOpenChange,
  footerSlot,
  variant = "desktop"
}: {
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  footerSlot?: React.ReactNode;
  variant?: "desktop" | "mobile";
}) {
  const width = collapsed ? SIDEBAR_COLLAPSED_W : SIDEBAR_EXPANDED_W;

  function persistCollapsed(next: boolean) {
    try {
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
    onCollapsedChange(next);
  }

  const sidebarInner = (
    <div className="flex h-full flex-col border-r border-slate-700/60 bg-[#0f172a]">
      <div className={clsx("flex items-center shrink-0 border-b border-slate-700/50", collapsed ? "h-14 justify-center px-2" : "h-14 gap-3 px-4")}>
        <NavLink
          to="/pos"
          className="flex min-w-0 items-center gap-2 outline-none ring-blue-500/40 focus-visible:ring-2"
          onClick={() => variant === "mobile" && onMobileOpenChange(false)}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-xs font-black tracking-tight text-white shadow-md shadow-blue-950/40">
            J
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <span className="block text-[15px] font-bold tracking-wide text-white">JASI</span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">ERP Retail</span>
            </div>
          )}
        </NavLink>
        {variant === "mobile" && !collapsed && (
          <button
            type="button"
            aria-label="Cerrar menú"
            className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            onClick={() => onMobileOpenChange(false)}
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-4">
        <div className="space-y-6">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              {!collapsed && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{section.title}</p>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={collapsed ? item.label : undefined}
                      end
                      onClick={() => variant === "mobile" && onMobileOpenChange(false)}
                      className={({ isActive }) =>
                        clsx(
                          "group flex items-center gap-3 rounded-lg py-2.5 text-[13px] font-medium outline-none transition-colors",
                          collapsed ? "justify-center px-0" : "px-3",
                          isActive
                            ? "bg-blue-600/22 text-blue-100 shadow-[inset_3px_0_0_rgba(59,130,246,0.9)]"
                            : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={clsx(
                              "h-[18px] w-[18px] shrink-0",
                              isActive ? "text-blue-300" : "text-slate-500 group-hover:text-slate-300"
                            )}
                            strokeWidth={1.75}
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>

      {footerSlot != null ? <div className={clsx("shrink-0 border-t border-slate-700/50 px-2 py-3", collapsed && "flex justify-center px-2")}>{footerSlot}</div> : null}

      {variant === "desktop" ? (
        <div className={clsx("shrink-0 border-t border-slate-700/50 p-2", collapsed && "flex justify-center")}>
          <button
            type="button"
            aria-label={collapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
            className={clsx(
              "flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-[12px] font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white",
              collapsed && "w-10 px-0"
            )}
            onClick={() => persistCollapsed(!collapsed)}
          >
            {collapsed ? <ChevronRight className="h-[18px] w-[18px]" strokeWidth={1.75} /> : <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            {!collapsed && <span>Ocultar barra</span>}
          </button>
        </div>
      ) : null}
    </div>
  );

  if (variant === "mobile") {
    return sidebarInner;
  }

  return (
    <motion.aside
      className="hidden shrink-0 lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-[100dvh]"
      animate={{ width }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      style={{ overflow: "hidden" }}
      aria-expanded={!collapsed}
    >
      <div style={{ width: SIDEBAR_EXPANDED_W, minHeight: "100%" }}>{sidebarInner}</div>
    </motion.aside>
  );
}

/** Lee preferencia inicial de sidebar (solo cliente). */
export function readSidebarCollapsedInitial(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function SidebarMobileToggle({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Abrir menú"
      className="flex min-h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 p-2 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
      onClick={onClick}
    >
      <Menu className="h-5 w-5" strokeWidth={1.75} />
    </button>
  );
}

/** Panel móvil con overlay animado */
export function SidebarMobileDrawer({
  mobileOpen,
  onMobileOpenChange,
  footerSlot
}: {
  mobileOpen: boolean;
  onMobileOpenChange: (v: boolean) => void;
  footerSlot?: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {mobileOpen ? (
        <motion.div className="fixed inset-0 z-[100] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Cerrar overlay" className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={() => onMobileOpenChange(false)} />
          <motion.div
            role="dialog"
            aria-modal
            aria-label="Navegación"
            initial={{ x: "-100%", opacity: 0.94 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "-100%", opacity: 0.94 }}
            transition={{ type: "tween", duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 left-0 w-[min(88vw,300px)] max-w-[300px]"
          >
            <SidebarNavigation
              variant="mobile"
              collapsed={false}
              onCollapsedChange={() => undefined}
              mobileOpen={mobileOpen}
              onMobileOpenChange={onMobileOpenChange}
              footerSlot={footerSlot}
            />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
