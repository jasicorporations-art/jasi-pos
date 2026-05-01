import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { logAuditEvent } from "@/modules/audit/auditService";
import { useCompany } from "@/modules/company/useCompany";
import { useAuth } from "@/modules/auth/useAuth";

type CompanyUserRow = {
  user_id: string;
  role: "admin" | "vendor" | "cashier" | "supervisor";
  user: {
    full_name: string;
    email: string;
  };
};

export function AdminPage() {
  const { activeCompanyId } = useCompany();
  const { session } = useAuth();
  const [users, setUsers] = useState<CompanyUserRow[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "vendor">("vendor");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadUsers() {
    if (!activeCompanyId) return;
    const { data, error } = await supabase
      .from("user_companies")
      .select("user_id,role,user:users(full_name,email)")
      .eq("company_id", activeCompanyId)
      .order("created_at", { ascending: true });
    if (error || !data) return;
    setUsers(data as unknown as CompanyUserRow[]);
  }

  useEffect(() => {
    void loadUsers();
  }, [activeCompanyId]);

  async function onAssign(event: FormEvent) {
    event.preventDefault();
    if (!activeCompanyId) return;
    setLoading(true);
    setStatus("");

    const { data, error } = await supabase.rpc("assign_user_to_company", {
      p_email: email,
      p_company_id: activeCompanyId,
      p_role: role
    });

    if (error) {
      setStatus(error.message);
    } else {
      setStatus(String(data ?? "Usuario actualizado"));
      if (session?.user.id) {
        void logAuditEvent({
          actorUserId: session.user.id,
          action: "admin.user_company_assigned",
          entityType: "user_companies",
          companyId: activeCompanyId,
          metadata: { email, role }
        });
      }
      setEmail("");
      await loadUsers();
    }
    setLoading(false);
  }

  return (
    <div className="space-y-4 text-white">
      <section className="rounded bg-slate-900 p-4">
        <h1 className="mb-3 text-xl font-semibold">Gestión de usuarios</h1>
        <p className="mb-4 text-sm text-slate-300">
          El admin de empresa puede asignar accesos con rol `admin` o `vendor` dentro de su empresa.
        </p>
        <form className="grid grid-cols-1 gap-2 md:grid-cols-4" onSubmit={onAssign}>
          <input
            className="rounded border border-slate-700 bg-slate-800 p-2 md:col-span-2"
            type="email"
            placeholder="correo@dominio.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <select
            className="rounded border border-slate-700 bg-slate-800 p-2"
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "vendor")}
          >
            <option value="vendor">Vendedor</option>
            <option value="admin">Admin</option>
          </select>
          <button className="rounded bg-emerald-600 p-2 font-semibold" disabled={loading} type="submit">
            {loading ? "Guardando..." : "Asignar acceso"}
          </button>
        </form>
        {status && <p className="mt-3 text-sm text-emerald-300">{status}</p>}
      </section>

      <section className="rounded bg-slate-900 p-4">
        <h2 className="mb-3 text-lg font-semibold">Usuarios de la empresa</h2>
        <div className="space-y-2">
          {users.map((user) => (
            <article key={user.user_id} className="flex items-center justify-between rounded bg-slate-800 p-2">
              <div>
                <p className="font-medium">{user.user.full_name}</p>
                <p className="text-sm text-slate-300">{user.user.email}</p>
              </div>
              <span className="rounded bg-slate-700 px-2 py-1 text-xs uppercase">{user.role}</span>
            </article>
          ))}
          {users.length === 0 && <p className="text-sm text-slate-400">No hay usuarios asignados.</p>}
        </div>
      </section>
    </div>
  );
}
