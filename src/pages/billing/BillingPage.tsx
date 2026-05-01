import { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  PLAN_LABELS,
  PLAN_LIMITS_DESC,
  PLAN_PRICING_USD,
  type PlanType
} from "@/modules/subscription/planConfig";
import { startStripeCheckoutSession } from "@/modules/subscription/billingApi";
import { useCompany } from "@/modules/company/useCompany";
import { usePlanStore } from "@/modules/subscription/planStore";

const ORDER: Exclude<PlanType, "starter">[] = ["bronze", "silver"];

export function BillingPage() {
  const { memberships, activeCompanyId, refreshMemberships } = useCompany();
  const refreshPlan = usePlanStore((s) => s.refresh);
  const [busy, setBusy] = useState<null | PlanType>(null);
  const [params] = useSearchParams();

  const activePlan = useMemo(() => {
    const m = memberships.find((mem) => mem.company_id === activeCompanyId);
    const raw = (m?.company as { plan_type?: string } | undefined)?.plan_type;
    const pt = raw === "bronze" || raw === "silver" || raw === "starter" ? raw : "starter";
    return pt as PlanType;
  }, [memberships, activeCompanyId]);

  useEffect(() => {
    const c = params.get("checkout");
    if (c === "success") {
      toast.success("Pago iniciado correctamente. Sincronizando plan...");
      void (async () => {
        await refreshMemberships();
        if (activeCompanyId) await refreshPlan(activeCompanyId);
      })();
      window.history.replaceState({}, "", "/billing");
    }
    if (c === "cancel") {
      toast.message("Checkout cancelado");
      window.history.replaceState({}, "", "/billing");
    }
  }, [params, refreshMemberships, refreshPlan, activeCompanyId]);

  async function subscribe(plan: "bronze" | "silver") {
    if (!activeCompanyId) return;
    setBusy(plan);
    try {
      await startStripeCheckoutSession(activeCompanyId, plan);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al abrir Stripe");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-10 pb-16 text-white">
      <section>
        <p className="text-xs uppercase tracking-[0.2em] text-blue-400">Suscripciones</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Planes JASI</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          Plan ancla gratis (Starter); los pagos se procesan de forma segura con Stripe Checkout. Tus límites se
          aplican también en base de datos.
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Plan actual:{" "}
          <span className="font-semibold text-slate-200">{PLAN_LABELS[activePlan as PlanType]}</span>. Solo admins
          pueden contratar planes de pago.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="text-lg font-semibold text-slate-100">Starter</h2>
        <p className="mt-2 text-sm text-slate-500">
          Sin cargo. Pensado para probar POS y operar día a día con techos cortos.{` `}
          <strong className="text-slate-300">{PLAN_LIMITS_DESC.starter.products}</strong>,{" "}
          <strong className="text-slate-300">{PLAN_LIMITS_DESC.starter.customers}</strong>, una sucursal, reportes
          “hoy” en Cobrado.
        </p>
        <p className="mt-2 text-xs text-slate-600">Se asigna automáticamente al crear tu empresa.</p>
      </section>

      <section>
        <h2 className="mb-6 text-lg font-semibold text-slate-200">Suscripciones de pago</h2>
        <div className="grid gap-6 md:grid-cols-2">
          {ORDER.map((pid) => {
            const featured = pid === "bronze";
            const limit = PLAN_LIMITS_DESC[pid];
            const price = PLAN_PRICING_USD[pid];
            return (
              <article
                key={pid}
                className={`relative flex flex-col rounded-2xl border p-6 ${
                  featured
                    ? "border-[color:var(--jasi-blue)]/65 bg-[color:var(--jasi-blue)]/[0.07] shadow-lg shadow-blue-950/40"
                    : "border-slate-800 bg-slate-900/60"
                }`}
              >
                {featured && (
                  <div className="absolute -top-3 left-6 rounded-full border border-emerald-500/40 bg-emerald-900/70 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-200">
                    El más popular
                  </div>
                )}
                <h3 className="text-xl font-semibold">{PLAN_LABELS[pid]}</h3>
                <p className="mt-1 text-sm text-slate-400">${price}/mes USD · Stripe Checkout.</p>
                <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-300">
                  <li className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {limit.products}
                  </li>
                  <li className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {limit.customers}
                  </li>
                  <li className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {limit.branches}
                  </li>
                  {limit.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={busy !== null || activePlan === pid}
                  onClick={() => void subscribe(pid)}
                  className={`mt-6 w-full rounded-xl py-3 text-sm font-semibold transition disabled:opacity-40 ${
                    featured
                      ? "bg-[color:var(--jasi-blue)] text-white hover:opacity-[0.95]"
                      : "border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700/90"
                  }`}
                >
                  {busy === pid ? (
                    <span className="inline-flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Abriendo Stripe…
                    </span>
                  ) : activePlan === pid ? (
                    "Plan vigente"
                  ) : pid === "silver" && activePlan === "bronze" ? (
                    "Mejorar a Plata"
                  ) : (
                    `Seleccionar ${PLAN_LABELS[pid]}`
                  )}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <p className="text-center text-xs text-slate-500">
        <Link className="text-blue-400 hover:underline" to="/pos">
          Volver al POS
        </Link>
      </p>
    </div>
  );
}
