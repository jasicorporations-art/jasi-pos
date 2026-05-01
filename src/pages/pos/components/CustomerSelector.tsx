import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@/modules/auth/useAuth";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import type { Customer } from "@/modules/customers/customerTypes";
import { localInsertPendingCustomer, localSearchCustomers } from "@/modules/local-db/localCustomerRepo";
import { syncManager } from "@/modules/sync/syncManager";
import { UpgradeLimitModal } from "@/modules/subscription/UpgradeLimitModal";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";

export type { Customer } from "@/modules/customers/customerTypes";

export function CustomerSelector({
  selectedCustomer,
  onSelectCustomer
}: {
  selectedCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
}) {
  const { session } = useAuth();
  const { activeCompanyId } = useCompany();
  const { activeBranchId } = useBranch();
  const { snapshot, canAddCustomer, refresh } = usePlanLimits();
  const [limitModal, setLimitModal] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Customer[]>([]);
  const [status, setStatus] = useState("");

  const [name, setName] = useState("");
  const [fiscalId, setFiscalId] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  async function loadCustomers(search = "") {
    if (!activeCompanyId || !activeBranchId) return;
    const rows = await localSearchCustomers(activeCompanyId, activeBranchId, search, 50);
    setItems(rows);
    if (syncManager.isOnline()) {
      void syncManager.pullCustomers(activeCompanyId, activeBranchId).then(() =>
        localSearchCustomers(activeCompanyId, activeBranchId, search, 50).then(setItems)
      );
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    void loadCustomers(query);
  }, [isOpen, query, activeCompanyId, activeBranchId]);

  async function onCreateCustomer(event: FormEvent) {
    event.preventDefault();
    if (!activeCompanyId || !activeBranchId) return;
    if (!canAddCustomer) {
      setLimitModal(true);
      return;
    }
    const id = crypto.randomUUID();
    await localInsertPendingCustomer({
      id,
      company_id: activeCompanyId,
      store_id: activeBranchId,
      nombre_completo_o_razon_social: name.trim(),
      identificacion_fiscal: fiscalId.trim() || null,
      telefono: phone.trim() || null,
      email: email.trim() || null,
      direccion: address.trim() || null
    });

    syncManager.requestPushSoon();

    const customer: Customer = {
      id,
      nombre_completo_o_razon_social: name.trim(),
      identificacion_fiscal: fiscalId.trim() || null,
      telefono: phone.trim() || null,
      email: email.trim() || null,
      direccion: address.trim() || null
    };
    onSelectCustomer(customer);
    setStatus("Cliente creado y seleccionado");
    setName("");
    setFiscalId("");
    setPhone("");
    setEmail("");
    setAddress("");
    await loadCustomers(query);
    void refresh();
  }

  async function bootstrapClients() {
    if (!activeCompanyId || !activeBranchId) return;
    if (syncManager.isOnline()) {
      await syncManager.pullCustomers(activeCompanyId, activeBranchId);
    }
    const rows = await localSearchCustomers(activeCompanyId, activeBranchId, "", 50);
    setItems(rows);
  }

  useEffect(() => {
    if (!activeCompanyId || !activeBranchId) return;
    void bootstrapClients();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar empresa/sucursal
  }, [activeCompanyId, activeBranchId]);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Cliente</p>
          <p className="text-sm text-white">
            {selectedCustomer ? selectedCustomer.nombre_completo_o_razon_social : "Consumidor final"}
          </p>
        </div>
        <div className="flex gap-2">
          {selectedCustomer && (
            <button className="rounded bg-slate-700 px-3 py-1 text-xs" onClick={() => onSelectCustomer(null)} type="button">
              Quitar
            </button>
          )}
          <button className="rounded bg-blue-700 px-3 py-1 text-xs" onClick={() => setIsOpen((v) => !v)} type="button">
            Seleccionar cliente
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="mt-3 space-y-3">
          <input
            className="w-full rounded border border-slate-700 bg-slate-800 p-2 text-sm text-white"
            placeholder="Buscar por nombre, teléfono o identificación fiscal"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <div className="max-h-36 space-y-1 overflow-auto rounded border border-slate-800 p-2">
            {items.map((customer) => (
              <button
                key={customer.id}
                className="block w-full rounded bg-slate-800 p-2 text-left text-sm hover:bg-slate-700"
                onClick={() => {
                  onSelectCustomer(customer);
                  setIsOpen(false);
                }}
                type="button"
              >
                <p className="font-semibold">{customer.nombre_completo_o_razon_social}</p>
                <p className="text-xs text-slate-400">
                  {customer.identificacion_fiscal ?? "Sin fiscal"} - {customer.telefono ?? "Sin teléfono"}
                </p>
              </button>
            ))}
            {items.length === 0 && <p className="text-xs text-slate-500">Sin resultados</p>}
          </div>

          <form className="grid grid-cols-1 gap-2 md:grid-cols-2" onSubmit={onCreateCustomer}>
            <input className="rounded border border-slate-700 bg-slate-800 p-2 text-sm" placeholder="Nombre o razón social" value={name} onChange={(e) => setName(e.target.value)} required />
            <input className="rounded border border-slate-700 bg-slate-800 p-2 text-sm" placeholder="Identificación fiscal (RNC/NIT/RFC)" value={fiscalId} onChange={(e) => setFiscalId(e.target.value)} />
            <input className="rounded border border-slate-700 bg-slate-800 p-2 text-sm" placeholder="Teléfono" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <input className="rounded border border-slate-700 bg-slate-800 p-2 text-sm" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className="rounded border border-slate-700 bg-slate-800 p-2 text-sm md:col-span-2" placeholder="Dirección" value={address} onChange={(e) => setAddress(e.target.value)} />
            <button className="rounded bg-emerald-700 p-2 text-sm font-semibold md:col-span-2" type="submit">
              Crear cliente rápido
            </button>
          </form>
          {status && <p className="text-xs text-emerald-300">{status}</p>}
        </div>
      )}

      {snapshot && (
        <UpgradeLimitModal
          open={limitModal}
          onOpenChange={setLimitModal}
          currentPlan={snapshot.planType}
          recommendedPlan={snapshot.planType === "starter" ? "bronze" : "silver"}
          title="Has alcanzado el límite de clientes del plan gratis"
          description="El plan Bronce te permite llevar hasta 50 clientes; Plata elimina ese tope por completo."
        />
      )}
    </div>
  );
}
