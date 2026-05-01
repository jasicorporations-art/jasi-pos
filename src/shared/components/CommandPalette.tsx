import { Command } from "cmdk";
import { Search } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";

const items = [
  { label: "POS · Punto de venta", path: "/pos" },
  { label: "Historial de ventas (reimpresión)", path: "/admin/sales-history" },
  { label: "Inventario", path: "/inventory" },
  { label: "Contabilidad", path: "/accounting" },
  { label: "Ventas históricas · Cobrado", path: "/cobrado-hoy" },
  { label: "Mi negocio", path: "/empresa" },
  { label: "Sucursales", path: "/sucursales" },
  { label: "Impresora térmica", path: "/settings/impresora" },
  { label: "Planes y suscripción", path: "/billing" },
  { label: "Administración", path: "/admin" },
  { label: "Historial · auditoría", path: "/history" }
];

export type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const groups = useMemo(() => items, []);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[140] bg-slate-950/70 p-4 backdrop-blur-sm" onClick={() => onOpenChange(false)}>
      <div className="mx-auto mt-20 w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-2" onClick={(e) => e.stopPropagation()}>
        <Command className="rounded-xl bg-transparent">
          <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <Command.Input className="w-full bg-transparent text-sm text-slate-100 outline-none" placeholder="Ir a..." />
          </div>
          <Command.List className="max-h-72 overflow-auto p-2">
            <Command.Empty className="px-3 py-4 text-sm text-slate-500">Sin resultados.</Command.Empty>
            {groups.map((item) => (
              <Command.Item
                key={item.path}
                className="cursor-pointer rounded-md px-3 py-2 text-sm text-slate-200 aria-selected:bg-slate-800"
                onSelect={() => {
                  navigate(item.path);
                  onOpenChange(false);
                }}
              >
                {item.label}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
