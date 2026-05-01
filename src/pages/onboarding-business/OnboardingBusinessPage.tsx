import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useCompany } from "@/modules/company/useCompany";

export function OnboardingBusinessPage() {
  const navigate = useNavigate();
  const { refreshMemberships } = useCompany();
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [rnc, setRnc] = useState("");
  const [address, setAddress] = useState("");
  const [branchName, setBranchName] = useState("Sucursal Principal");
  const [branchCode, setBranchCode] = useState("MAIN");
  const [businessType, setBusinessType] = useState("general");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setStatus("");
    const { error } = await supabase.rpc("initialize_business_for_current_user", {
      p_company_name: companyName,
      p_phone: phone,
      p_rnc: rnc,
      p_address: address,
      p_branch_name: branchName,
      p_branch_code: branchCode,
      p_business_type: businessType
    });

    if (error) {
      setStatus(error.message);
      setLoading(false);
      return;
    }

    await refreshMemberships();
    navigate("/pos");
    setLoading(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <form className="w-full max-w-xl space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6" onSubmit={onSubmit}>
        <h1 className="text-2xl font-semibold">Configura tu negocio</h1>
        <p className="text-sm text-slate-400">Completa estos datos para crear tu empresa y sucursal principal.</p>
        <input className="w-full rounded border border-slate-700 bg-slate-800 p-2" placeholder="Nombre del negocio" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input className="rounded border border-slate-700 bg-slate-800 p-2" placeholder="Teléfono" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <input className="rounded border border-slate-700 bg-slate-800 p-2" placeholder="RNC" value={rnc} onChange={(e) => setRnc(e.target.value)} />
        </div>
        <input className="w-full rounded border border-slate-700 bg-slate-800 p-2" placeholder="Dirección" value={address} onChange={(e) => setAddress(e.target.value)} />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input className="rounded border border-slate-700 bg-slate-800 p-2" placeholder="Nombre de sucursal" value={branchName} onChange={(e) => setBranchName(e.target.value)} />
          <input className="rounded border border-slate-700 bg-slate-800 p-2" placeholder="Código de sucursal" value={branchCode} onChange={(e) => setBranchCode(e.target.value.toUpperCase())} />
          <select className="rounded border border-slate-700 bg-slate-800 p-2 md:col-span-2" value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
            <option value="general">General</option>
            <option value="supermercado">Supermercado</option>
            <option value="ferreteria">Ferretería</option>
            <option value="repuestos">Repuestos</option>
            <option value="ropa">Ropa</option>
          </select>
        </div>
        {status && <p className="text-sm text-amber-300">{status}</p>}
        <button className="w-full rounded bg-blue-600 p-3 font-semibold" disabled={loading} type="submit">
          {loading ? "Guardando..." : "Crear negocio"}
        </button>
      </form>
    </main>
  );
}
