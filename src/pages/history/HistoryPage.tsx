import { useEffect, useMemo, useState } from "react";
import { resolveCurrencyCode, type SupportedCurrencyCode } from "@/lib/currencyCatalog";
import { formatCurrency } from "@/lib/formatCurrency";
import { supabase } from "@/lib/supabase";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";

type AuditLogRow = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  created_at: string;
  metadata: Record<string, unknown>;
  actor_user_id: string;
  actor?: {
    full_name: string;
    email: string;
  };
};

function num(meta: Record<string, unknown>, key: string): number {
  const v = meta[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Resumen legible para ventas y sync POS (usa campos guardados por usePos). */
function formatSaleMetadataSummary(
  action: string,
  meta: Record<string, unknown>,
  companyCurrencyCode: SupportedCurrencyCode
): string | null {
  const isSaleLog =
    action.startsWith("pos.checkout.") || action === "pos.sync.pending_sale_synced";
  if (!isSaleLog) return null;

  const recordedCode = typeof meta.currency_code === "string" ? meta.currency_code : null;
  const ccy = resolveCurrencyCode(recordedCode, companyCurrencyCode);

  const totalFmt = meta.total_formatted != null ? String(meta.total_formatted) : null;
  const totalRaw = meta.total != null ? num(meta, "total") : null;

  const methodLabel =
    typeof meta.payment_method_label === "string"
      ? meta.payment_method_label
      : typeof meta.payment_method === "string"
        ? meta.payment_method
        : null;

  const parts: string[] = [];
  if (totalRaw != null && Number.isFinite(totalRaw)) parts.push(`Total ${formatCurrency(totalRaw, ccy)}`);
  else if (totalFmt) parts.push(`Total ${totalFmt}`);

  const cash = num(meta, "cash_amount");
  const card = num(meta, "card_amount");
  const pm = typeof meta.payment_method === "string" ? meta.payment_method : "";
  if (pm === "mixed" || (cash > 0 && card > 0)) {
    parts.push(`Efectivo ${formatCurrency(cash, ccy)} · Tarjeta ${formatCurrency(card, ccy)}`);
  } else if (cash > 0 && pm === "cash") {
    parts.push(`Cobrado efectivo ${formatCurrency(cash, ccy)}`);
  } else if (card > 0 && pm === "card") {
    parts.push(`Cobrado tarjeta ${formatCurrency(card, ccy)}`);
  }

  const provider = typeof meta.payment_provider === "string" ? meta.payment_provider : null;
  if (provider && provider !== "manual") parts.push(`Proveedor: ${provider}`);

  const ref = meta.payment_reference != null && String(meta.payment_reference).trim() !== "" ? String(meta.payment_reference) : null;
  if (ref) parts.push(`Ref. ${ref}`);

  const items = num(meta, "items_count");
  if (items > 0) parts.push(`${Math.round(items)} ítem(s)`);

  const invoice = typeof meta.invoice_type === "string" ? meta.invoice_type : null;
  if (invoice && invoice !== "ticket_simple") parts.push(`Factura: ${invoice.replace(/_/g, " ")}`);

  return parts.length > 0 ? parts.join(" · ") : null;
}

export function HistoryPage() {
  const { activeCompanyId } = useCompany();
  const { activeBranchId } = useBranch();
  const { currencyCode } = useCurrencyFormatting();
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadLogs() {
    if (!activeCompanyId) return;
    setLoading(true);
    let query = supabase
      .from("audit_logs")
      .select("id,action,entity_type,entity_id,created_at,metadata,actor_user_id,actor:users(full_name,email)")
      .eq("company_id", activeCompanyId)
      .order("created_at", { ascending: false })
      .limit(200);

    if (activeBranchId) {
      query = query.eq("branch_id", activeBranchId);
    }
    if (actionFilter.trim()) {
      query = query.ilike("action", `%${actionFilter.trim()}%`);
    }

    const { data, error } = await query;
    if (!error && data) {
      setLogs(data as unknown as AuditLogRow[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadLogs();
  }, [activeCompanyId, activeBranchId]);

  const grouped = useMemo(() => {
    const sections = new Map<string, AuditLogRow[]>();
    for (const log of logs) {
      const day = new Date(log.created_at).toLocaleDateString();
      const prev = sections.get(day) ?? [];
      prev.push(log);
      sections.set(day, prev);
    }
    return Array.from(sections.entries());
  }, [logs]);

  return (
    <div className="space-y-4 text-white">
      <section className="rounded bg-slate-900 p-4">
        <h1 className="mb-3 text-xl font-semibold">Historial de movimientos</h1>
        <div className="flex gap-2">
          <input
            className="w-full rounded border border-slate-700 bg-slate-800 p-2"
            placeholder="Filtrar por acción (ej: pos.checkout, auth.login)"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          />
          <button className="rounded bg-emerald-600 px-4 py-2 font-semibold" onClick={() => void loadLogs()}>
            Buscar
          </button>
        </div>
      </section>

      <section className="rounded bg-slate-900 p-4">
        {loading && <p className="text-sm text-slate-300">Cargando historial...</p>}
        {!loading && grouped.length === 0 && <p className="text-sm text-slate-400">Sin movimientos registrados.</p>}

        <div className="space-y-5">
          {grouped.map(([day, items]) => (
            <div key={day}>
              <h2 className="mb-2 text-sm font-semibold uppercase text-slate-300">{day}</h2>
              <div className="space-y-2">
                {items.map((item) => {
                  const saleSummary = formatSaleMetadataSummary(item.action, item.metadata, currencyCode);
                  const metaKeys = Object.keys(item.metadata ?? {}).length;
                  const shortEntity =
                    item.entity_id &&
                    `${item.entity_id.length > 10 ? `${item.entity_id.slice(0, 8)}…` : item.entity_id}`;

                  return (
                    <article key={item.id} className="rounded bg-slate-800 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">{item.action}</p>
                        <span className="text-xs text-slate-300">
                          {new Date(item.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-sm text-slate-300">
                        Usuario: {item.actor?.full_name ?? item.actor_user_id} ({item.actor?.email ?? "sin correo"})
                      </p>
                      <p className="text-xs text-slate-400">
                        Entidad: {item.entity_type} {shortEntity ? `#${shortEntity}` : ""}
                      </p>
                      {saleSummary ? (
                        <p className="mt-2 rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-3 py-2 text-sm tabular-nums text-emerald-100">
                          {saleSummary}
                        </p>
                      ) : metaKeys > 0 ? (
                        <pre className="mt-2 max-h-24 overflow-auto rounded bg-slate-950/80 p-2 text-[10px] text-slate-500">
                          {JSON.stringify(item.metadata)}
                        </pre>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
