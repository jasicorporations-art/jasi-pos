import * as Dialog from "@radix-ui/react-dialog";
import { Sparkles, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { PLAN_LABELS, type PlanType } from "@/modules/subscription/planConfig";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Plan actual cuando se bloqueó */
  currentPlan: PlanType;
  /** Recomendado: bronze desde starter, silver desde bronze */
  recommendedPlan: "bronze" | "silver";
  title?: string;
  description?: string;
};

export function UpgradeLimitModal({
  open,
  onOpenChange,
  currentPlan,
  recommendedPlan,
  title = "Has alcanzado el límite de tu plan gratuito",
  description
}: Props) {
  const recPrice = recommendedPlan === "bronze" ? "$25/mes" : "$59/mes";
  const recName = PLAN_LABELS[recommendedPlan];

  const defaultDesc =
    currentPlan === "starter"
      ? "Tu negocio ya usa todo el espacio del plan Starter. Pasá al plan Bronce para inventario ilimitado, más clientes y facturación fiscal."
      : "Subí a Plata para clientes ilimitados, sucursales ilimitadas y operar sin techos artificial.";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out fade-in-0 fade-out-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            "fixed left-1/2 top-[45%] z-[100] w-[95vw] max-w-[95vw] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[color:var(--jasi-blue)]/35 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/60 p-[1px] shadow-2xl shadow-blue-950/40 outline-none sm:w-[min(100vw-1.25rem,26rem)] sm:max-w-[26rem]"
          )}
        >
          <div className="rounded-[15px] bg-slate-900/96 p-6">
            <div className="mb-4 inline-flex rounded-full border border-emerald-500/30 bg-emerald-950/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              <Sparkles className="mr-1.5 inline h-3.5 w-3.5" />
              Upgrade sugerido · {PLAN_LABELS[currentPlan]}
            </div>
            <Dialog.Title className="text-lg font-semibold leading-snug tracking-tight text-white">
              {title}
            </Dialog.Title>
            <p id="upgrade-desc" className="mt-3 text-sm leading-relaxed text-slate-400">
              {description ?? defaultDesc}
            </p>

            <div className="mt-5 rounded-xl border border-slate-800 bg-blue-950/25 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-400">El siguiente paso</p>
              <p className="mt-2 text-xl font-semibold text-white">{recName}</p>
              <p className="text-sm tabular-nums text-slate-300">{recPrice}</p>
              <p className="mt-3 text-xs text-slate-500">
                Facturación segura con Stripe Checkout. Cancelá cuando quieras desde el portal de cliente.
              </p>
              <Dialog.Close asChild>
                <Link
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--jasi-blue)] py-3 text-sm font-semibold text-white transition hover:opacity-[0.93]"
                  to="/billing"
                  onClick={() => onOpenChange(false)}
                >
                  Ver planes y mejorar cuenta
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Dialog.Close>
              <Dialog.Close className="mt-3 block w-full text-center text-xs text-slate-500 underline-offset-2 hover:text-slate-400 hover:underline">
                Entendido, volver después
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
