import { useMemo } from "react";
import { Link } from "react-router-dom";
import { PLAN_LABELS } from "@/modules/subscription/planConfig";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";

function Bar({
  label,
  used,
  max
}: {
  label: string;
  used: number;
  max: number | null;
}) {
  const pct = max === null ? null : Math.min(100, Math.round((used / max) * 100));
  return (
    <div className="min-w-[120px] flex-1">
      <div className="flex items-baseline justify-between gap-1 text-[10px] text-slate-500">
        <span>{label}</span>
        <span className="tabular-nums text-slate-400">{max === null ? `${used} · ∞` : `${used}/${max}`}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-all ${max !== null && used >= max ? "bg-amber-500" : max === null ? "bg-emerald-600/70" : "bg-[color:var(--jasi-blue)]"}`}
          style={{ width: `${pct === null ? 85 : pct}%` }}
        />
      </div>
    </div>
  );
}

export function PlanUsageStrip() {
  const { snapshot, loading } = usePlanLimits();

  const body = useMemo(() => {
    if (loading || !snapshot) {
      return <span className="text-[11px] text-slate-500">Plan · …</span>;
    }
    return (
      <div className="flex flex-wrap items-center gap-3 lg:gap-4">
        <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-blue-400/95">
          {PLAN_LABELS[snapshot.planType]}
        </span>
        <Bar label="Prod." used={snapshot.counts.products} max={snapshot.limits.products} />
        <Bar label="Clientes" used={snapshot.counts.customers} max={snapshot.limits.customers} />
        <Bar label="Sucs." used={snapshot.counts.branches} max={snapshot.limits.branches} />
        <Link
          to="/billing"
          className="shrink-0 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-blue-400 hover:border-[color:var(--jasi-blue)]/50 hover:text-blue-300"
        >
          Planes
        </Link>
      </div>
    );
  }, [loading, snapshot]);

  return (
    <div className="hidden rounded-lg border border-slate-800/90 bg-slate-950/50 px-3 py-2 md:block xl:max-w-xl">{body}</div>
  );
}
