import { Customer } from "@/pages/pos/components/CustomerSelector";
import { useBusinessConfig } from "@/modules/business/useBusinessConfig";
import { useBranch } from "@/modules/branch/useBranch";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";

type Item = {
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  metadata?: Record<string, unknown>;
};

export function InvoiceTemplate({
  invoiceNumber,
  items,
  customer,
  totals,
  invoiceType
}: {
  invoiceNumber: string;
  items: Item[];
  customer: Customer | null;
  invoiceType: "ticket_simple" | "factura_fiscal";
  totals: { subtotal: number; tax: number; grandTotal: number };
}) {
  const { memberships, activeCompanyId } = useCompany();
  const { memberships: branchMemberships, activeBranchId } = useBranch();
  const businessConfig = useBusinessConfig();
  const { formatCurrency } = useCurrencyFormatting();

  const company = memberships.find((m) => m.company_id === activeCompanyId)?.company;
  const branch = branchMemberships.find((b) => b.branch_id === activeBranchId)?.branch;

  return (
    <div className="bg-white p-6 text-black">
      <header className="mb-4 border-b pb-3">
        <h1 className="text-xl font-bold">{company?.name ?? "JASI"}</h1>
        <p className="text-sm">Tel: {(company as { phone?: string } | undefined)?.phone ?? "N/A"}</p>
        <p className="text-sm">Dirección: {(company as { address?: string } | undefined)?.address ?? "N/A"}</p>
        <p className="text-xs">Sucursal: {branch?.name ?? "-"}</p>
      </header>

      <section className="mb-4 text-sm">
        <p>Factura #: {invoiceNumber}</p>
        <p>Tipo: {invoiceType === "factura_fiscal" ? "Factura Empresarial" : "Ticket Simple"}</p>
        {customer && (
          <div className="mt-2 rounded border p-2">
            <p><strong>Cliente:</strong> {customer.nombre_completo_o_razon_social}</p>
            <p><strong>Fiscal:</strong> {customer.identificacion_fiscal ?? "-"}</p>
            <p><strong>Dirección:</strong> {customer.direccion ?? "-"}</p>
          </div>
        )}
      </section>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-1 text-left">Producto</th>
            <th className="py-1 text-left">{businessConfig.invoiceProductDescriptorLabel}</th>
            <th className="py-1 text-right">Cant.</th>
            <th className="py-1 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={`${item.name}-${i}`} className="border-b">
              <td className="py-1">{item.name}</td>
              <td className="py-1">
                {businessConfig.businessType === "repuestos"
                  ? `${String(item.metadata?.brand ?? "-")} / ${String(item.metadata?.model ?? "-")}`
                  : String(item.metadata?.unit ?? "-")}
              </td>
              <td className="py-1 text-right">{item.quantity.toFixed(2)}</td>
              <td className="py-1 text-right tabular-nums">
                {formatCurrency((item.unitPrice - item.discount) * item.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="mt-4 space-y-1 text-right text-sm">
        <p>Base imponible: {formatCurrency(totals.subtotal)}</p>
        <p>Impuestos: {formatCurrency(totals.tax)}</p>
        <p className="text-base font-bold">Total: {formatCurrency(totals.grandTotal)}</p>
      </footer>
    </div>
  );
}
