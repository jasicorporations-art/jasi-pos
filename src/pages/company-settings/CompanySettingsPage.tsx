import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { coerceSupportedCurrencyCode, type SupportedCurrencyCode } from "@/lib/currencyCatalog";
import { useBranch } from "@/modules/branch/useBranch";
import { companyRepository } from "@/modules/company/companyRepository";
import type { BusinessTypeSlug } from "@/modules/company/types";
import { useCompany } from "@/modules/company/useCompany";
import { CurrencySelect } from "@/pages/company-settings/CurrencySelect";

const BUSINESS_OPTIONS: { value: BusinessTypeSlug; label: string }[] = [
  { value: "general", label: "General" },
  { value: "supermercado", label: "Supermercado" },
  { value: "ferreteria", label: "Ferretería" },
  { value: "repuestos", label: "Repuestos" },
  { value: "ropa", label: "Ropa" }
];

/** Edición del perfil de la empresa activa (Supabase RPC `update_company_profile`). */
export function CompanySettingsPage() {
  const { activeCompanyId, memberships, refreshMemberships } = useCompany();
  const { refreshBranches } = useBranch();

  const activeMembership = useMemo(
    () => memberships.find((m) => m.company_id === activeCompanyId),
    [activeCompanyId, memberships]
  );

  const canEdit = useMemo(() => {
    const r = activeMembership?.role;
    return r === "owner" || r === "admin" || r === "supervisor";
  }, [activeMembership]);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [rnc, setRnc] = useState("");
  const [address, setAddress] = useState("");
  const [businessType, setBusinessType] = useState<BusinessTypeSlug>("general");
  const [currencyCode, setCurrencyCode] = useState<SupportedCurrencyCode>("DOP");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const c = activeMembership?.company;
    if (!c) return;
    setName(c.name ?? "");
    setPhone(typeof c.phone === "string" ? c.phone : "");
    setRnc(typeof c.rnc === "string" ? c.rnc : "");
    setAddress(typeof c.address === "string" ? c.address : "");
    const raw = typeof c.business_type === "string" ? c.business_type : "general";
    const normalized = BUSINESS_OPTIONS.some((o) => o.value === raw) ? (raw as BusinessTypeSlug) : "general";
    setBusinessType(normalized);
    setCurrencyCode(coerceSupportedCurrencyCode(typeof c.currency_code === "string" ? c.currency_code : null));
  }, [activeMembership]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activeCompanyId) return;
    if (!canEdit) {
      toast.error("No tenés permiso para editar los datos del negocio.");
      return;
    }
    setLoading(true);
    try {
      await companyRepository.updateCompanyProfile({
        companyId: activeCompanyId,
        name: name.trim(),
        phone,
        rnc,
        address,
        businessType,
        currencyCode
      });
      await refreshMemberships();
      await refreshBranches();
      toast.success("Información del negocio guardada.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron guardar los datos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 text-white">
      <div>
        <h1 className="text-xl font-semibold">Datos del negocio</h1>
        <p className="mt-1 text-sm text-slate-400">
          Nombre público, contacto fiscal y tipo de giro (afectan catálogo sugerido y campos del POS según sucursales).
        </p>
      </div>

      {!canEdit && (
        <div className="rounded-lg border border-amber-700/40 bg-amber-950/40 px-4 py-3 text-sm text-amber-100">
          Tu rol es solo de caja o consulta. Pedí a un administrador que actualice los datos si hace falta.
        </div>
      )}

      <form className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6" onSubmit={(e) => void onSubmit(e)}>
        <div className="grid gap-2">
          <label className="text-xs font-medium text-slate-400">Nombre del negocio</label>
          <input
            required
            className="rounded border border-slate-700 bg-slate-800 p-2"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading}
            readOnly={!canEdit}
          />
        </div>

        {activeMembership?.company?.slug && (
          <p className="text-xs text-slate-500">
            Identificador interno (slug): <span className="font-mono text-slate-400">{activeMembership.company.slug}</span>
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="grid gap-2">
            <label className="text-xs font-medium text-slate-400">Teléfono</label>
            <input
              className="rounded border border-slate-700 bg-slate-800 p-2"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={loading}
              readOnly={!canEdit}
            />
          </div>
          <div className="grid gap-2">
            <label className="text-xs font-medium text-slate-400">RNC / identificación fiscal</label>
            <input
              className="rounded border border-slate-700 bg-slate-800 p-2"
              value={rnc}
              onChange={(e) => setRnc(e.target.value)}
              disabled={loading}
              readOnly={!canEdit}
            />
          </div>
        </div>

        <div className="grid gap-2">
          <label className="text-xs font-medium text-slate-400">Dirección</label>
          <input
            className="rounded border border-slate-700 bg-slate-800 p-2"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={loading}
            readOnly={!canEdit}
          />
        </div>

        <div className="grid gap-2">
          <label className="text-xs font-medium text-slate-400" htmlFor="company-currency">
            Moneda base del negocio
          </label>
          <CurrencySelect
            id="company-currency"
            value={currencyCode}
            onChange={(v) => setCurrencyCode(v)}
            disabled={loading || !canEdit}
          />
          <p className="text-xs text-slate-500">
            Los precios en POS, inventario y reportes contables usan esta moneda. Una sola divisa por empresa evita
            confusiones contables entre sucursales.
          </p>
        </div>

        <div className="grid gap-2">
          <label className="text-xs font-medium text-slate-400">Tipo de negocio</label>
          <select
            className="rounded border border-slate-700 bg-slate-800 p-2"
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value as BusinessTypeSlug)}
            disabled={loading || !canEdit}
          >
            {BUSINESS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500">
            Al cambiar el giro, las sucursales de esta empresa se alinean al mismo tipo (formularios e inventario se adaptan).
          </p>
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 py-3 font-semibold hover:bg-blue-500 disabled:opacity-50"
          >
            {loading ? "Guardando…" : "Guardar cambios"}
          </button>
        )}
      </form>
    </div>
  );
}
