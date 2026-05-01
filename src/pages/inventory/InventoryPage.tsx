import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Smartphone } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useBusinessConfig } from "@/modules/business/useBusinessConfig";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";
import { localUpsertProduct, type RemoteProductRow } from "@/modules/local-db/localProductRepo";
import { UpgradeLimitModal } from "@/modules/subscription/UpgradeLimitModal";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";
import { BarcodeScanModal } from "@/shared/components/BarcodeScanModal";

type Category = {
  id: string;
  name: string;
};

type ProductRow = {
  id: string;
  name: string;
  barcode: string;
  sale_price: number;
  cost_price: number;
  stock: number;
  min_stock: number;
  metadata?: Record<string, unknown> | null;
  category?: { name: string } | Array<{ name: string }> | null;
};

function makeInternalBarcode() {
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `MAN-${Date.now()}-${random}`;
}

export function InventoryPage() {
  const { activeCompanyId } = useCompany();
  const { formatCurrency } = useCurrencyFormatting();
  const businessConfig = useBusinessConfig();
  const { snapshot, canAddProduct, refresh } = usePlanLimits();
  const [limitModal, setLimitModal] = useState(false);
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [salePrice, setSalePrice] = useState("0");
  const [costPrice, setCostPrice] = useState("0");
  const [stock, setStock] = useState("0");
  const [minStock, setMinStock] = useState("0");
  const [categoryId, setCategoryId] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [unit, setUnit] = useState("Unidades");
  const [weight, setWeight] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const onBarcodeDecoded = useCallback((code: string) => {
    setBarcode(code);
    const short = code.length > 42 ? `${code.slice(0, 42)}…` : code;
    setStatus(`Código cargado: ${short}`);
  }, []);

  async function loadCategories() {
    const { data } = await supabase.from("categories").select("id,name").order("name");
    setCategories((data as Category[]) ?? []);
  }

  async function createCategory() {
    const categoryName = newCategoryName.trim();
    if (!categoryName) {
      setStatus("Escribe un nombre de categoría");
      return;
    }
    const { data, error } = await supabase
      .from("categories")
      .insert({ name: categoryName })
      .select("id,name")
      .single();

    if (error) {
      setStatus(error.message);
      return;
    }

    const created = data as Category;
    setCategories((prev) => {
      const merged = [...prev.filter((item) => item.id !== created.id), created];
      return merged.sort((a, b) => a.name.localeCompare(b.name));
    });
    setCategoryId(created.id);
    setNewCategoryName("");
    setStatus(`Categoría creada: ${created.name}`);
  }

  async function loadProducts() {
    if (!activeCompanyId) return;
    const { data } = await supabase
      .from("products")
      .select("id,name,barcode,sale_price,cost_price,stock,min_stock,metadata,category:categories(name)")
      .eq("company_id", activeCompanyId)
      .order("created_at", { ascending: false })
      .limit(200);
    setProducts(((data as unknown as ProductRow[]) ?? []).map((row) => ({
      ...row,
      category: Array.isArray(row.category) ? row.category[0] ?? null : row.category ?? null
    })));
  }

  useEffect(() => {
    void loadCategories();
    void loadProducts();
  }, [activeCompanyId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activeCompanyId) return;
    if (!canAddProduct) {
      setLimitModal(true);
      setStatus("");
      return;
    }
    setLoading(true);
    setStatus("");

    const finalBarcode = barcode.trim() || makeInternalBarcode();
    const metadata: Record<string, unknown> = { unit };
    if (businessConfig.showWeightField && weight) metadata.weight = weight;
    if (businessConfig.showExpiryField && expiryDate) metadata.expiry_date = expiryDate;
    if (businessConfig.showVehicleFields) {
      if (brand) metadata.brand = brand;
      if (model) metadata.model = model;
    }

    const { data: created, error } = await supabase
      .from("products")
      .insert({
        company_id: activeCompanyId,
        name: name.trim(),
        barcode: finalBarcode,
        sale_price: salePrice,
        cost_price: costPrice,
        stock,
        min_stock: minStock,
        category_id: categoryId || null,
        metadata
      })
      .select("id,company_id,name,barcode,sale_price,stock,min_stock,updated_at")
      .single();

    if (error || !created) {
      setStatus(error?.message ?? "No se pudo crear el producto");
    } else {
      const row: RemoteProductRow = {
        ...(created as RemoteProductRow),
        sale_price: Number((created as { sale_price: number }).sale_price),
        stock: Number((created as { stock: number }).stock),
        min_stock: Number((created as { min_stock: number }).min_stock)
      };
      await localUpsertProduct(row);

      setStatus(`Producto creado (${finalBarcode})`);
      setName("");
      setBarcode("");
      setSalePrice("0");
      setCostPrice("0");
      setStock("0");
      setMinStock("0");
      setCategoryId("");
      setUnit("Unidades");
      setWeight("");
      setExpiryDate("");
      setBrand("");
      setModel("");
      await loadProducts();
      void refresh();
    }
    setLoading(false);
  }

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((item) => item.name.toLowerCase().includes(q) || item.barcode.toLowerCase().includes(q));
  }, [products, query]);

  return (
    <div className="space-y-4 text-white">
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 md:p-6">
        <h1 className="mb-2 font-semibold [font-size:var(--jasi-text-title,1.25rem)]">Inventario - Alta manual de productos</h1>
        <p className="mb-4 text-sm text-slate-400">
          Podés cargar código con la cámara del celular o una foto del código de barras/QR; también podés crear productos sin
          código y se generará uno interno.
        </p>
        <form className="grid grid-cols-1 gap-3 md:grid-cols-3" onSubmit={onSubmit}>
          <input className="rounded border border-slate-700 bg-slate-800 p-2" placeholder="Nombre del producto" value={name} onChange={(e) => setName(e.target.value)} required />
          <div className="flex flex-wrap gap-2">
            <input
              className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-800 p-2"
              placeholder="Código de barras (opcional)"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
            />
            <button
              type="button"
              title="Escáner con cámara o foto"
              onClick={() => setScannerOpen(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded border border-[color:var(--jasi-blue)]/50 bg-[color:var(--jasi-blue)]/15 px-3 py-2 text-sm font-medium text-blue-50 hover:bg-[color:var(--jasi-blue)]/25"
            >
              <Smartphone className="h-4 w-4" />
              Escanear
            </button>
          </div>
          <select className="rounded border border-slate-700 bg-slate-800 p-2" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Sin categoría</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
          <div className="flex gap-2 md:col-span-2">
            <input
              className="w-full rounded border border-slate-700 bg-slate-800 p-2"
              placeholder="Nueva categoría"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
            />
            <button className="rounded bg-slate-700 px-3 py-2 text-sm font-semibold" onClick={() => void createCategory()} type="button">
              Crear
            </button>
          </div>
          <input className="rounded border border-slate-700 bg-slate-800 p-2" type="number" step="0.01" min="0" placeholder="Precio costo" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} required />
          <input className="rounded border border-slate-700 bg-slate-800 p-2" type="number" step="0.01" min="0" placeholder="Precio venta" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} required />
          <input className="rounded border border-slate-700 bg-slate-800 p-2" type="number" step="0.001" min="0" placeholder="Stock inicial" value={stock} onChange={(e) => setStock(e.target.value)} required />
          <input className="rounded border border-slate-700 bg-slate-800 p-2 md:col-span-2" type="number" step="0.001" min="0" placeholder="Stock mínimo" value={minStock} onChange={(e) => setMinStock(e.target.value)} required />
          <select className="rounded border border-slate-700 bg-slate-800 p-2" value={unit} onChange={(e) => setUnit(e.target.value)}>
            {businessConfig.unitOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          {businessConfig.showWeightField && (
            <input className="rounded border border-slate-700 bg-slate-800 p-2" type="number" min="0" step="0.001" placeholder="Peso" value={weight} onChange={(e) => setWeight(e.target.value)} />
          )}
          {businessConfig.showExpiryField && (
            <input className="rounded border border-slate-700 bg-slate-800 p-2" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
          )}
          {businessConfig.showVehicleFields && (
            <>
              <input className="rounded border border-slate-700 bg-slate-800 p-2" placeholder="Marca" value={brand} onChange={(e) => setBrand(e.target.value)} />
              <input className="rounded border border-slate-700 bg-slate-800 p-2" placeholder="Modelo / Año" value={model} onChange={(e) => setModel(e.target.value)} />
            </>
          )}
          <button className="rounded bg-blue-600 p-2 font-semibold" disabled={loading} type="submit">
            {loading ? "Guardando..." : "Crear producto"}
          </button>
        </form>
        {status && <p className="mt-3 text-sm text-emerald-300">{status}</p>}
      </section>

      <BarcodeScanModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDecoded={onBarcodeDecoded}
        title="Código para inventario"
      />

      {snapshot && (
        <UpgradeLimitModal
          open={limitModal}
          onOpenChange={setLimitModal}
          currentPlan={snapshot.planType}
          recommendedPlan={snapshot.planType === "starter" ? "bronze" : "silver"}
          title="Has alcanzado el límite de tu plan gratuito. ¡Haz crecer tu negocio con el Plan Bronce!"
          description="Tu inventario llegó al tope incluido. Desbloqueá productos sin límite, más clientes y facturación fiscal con Bronce o Plata."
        />
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 md:p-6">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold">Productos</h2>
          <input className="min-h-11 w-full rounded border border-slate-700 bg-slate-800 px-3 py-2 text-base sm:max-w-sm sm:text-sm" placeholder="Buscar por nombre o código" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {/* Tabla escritorio */}
        <div className="hidden lg:block lg:max-h-[56vh] lg:overflow-y-auto lg:rounded-lg lg:border lg:border-slate-800">
          {filteredProducts.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">No hay productos para mostrar.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[640px] w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-[1] bg-slate-900/98 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="border-b border-slate-800 px-2 py-2">Producto</th>
                    <th className="border-b border-slate-800 px-2 py-2">Código</th>
                    <th className="border-b border-slate-800 px-2 py-2 text-right">Costo</th>
                    <th className="border-b border-slate-800 px-2 py-2 text-right">Venta</th>
                    <th className="border-b border-slate-800 px-2 py-2 text-right">Stock</th>
                    <th className="border-b border-slate-800 px-2 py-2 text-right">Categoría</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredProducts.map((item) => {
                    const categoryName = Array.isArray(item.category)
                      ? item.category[0]?.name ?? "Sin categoría"
                      : item.category?.name ?? "Sin categoría";
                    return (
                      <tr key={item.id} className="hover:bg-slate-950/80">
                        <td className="max-w-[10rem] truncate px-2 py-2 font-medium">{item.name}</td>
                        <td className="px-2 py-2 font-mono text-xs text-slate-300">{item.barcode}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatCurrency(Number(item.cost_price))}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatCurrency(Number(item.sale_price))}</td>
                        <td className="px-2 py-2 text-right">{Number(item.stock).toFixed(2)}</td>
                        <td className="px-2 py-2 text-right text-slate-400">{categoryName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Tarjetas móvil / tablet */}
        <div className="grid max-h-[65vh] grid-cols-1 gap-3 overflow-y-auto overscroll-contain sm:grid-cols-2 lg:hidden">
          {filteredProducts.length === 0 && (
            <p className="col-span-full py-8 text-center text-sm text-slate-400">No hay productos para mostrar.</p>
          )}
          {filteredProducts.map((item) => {
            const categoryName = Array.isArray(item.category)
              ? item.category[0]?.name ?? "Sin categoría"
              : item.category?.name ?? "Sin categoría";
            const descriptor = businessConfig.showVehicleFields
              ? `${String(item.metadata?.brand ?? "-")} / ${String(item.metadata?.model ?? "-")}`
              : businessConfig.showExpiryField
                ? String(item.metadata?.expiry_date ?? "-")
                : String(item.metadata?.unit ?? "-");
            return (
              <article key={item.id} className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm shadow-sm">
                <h3 className="text-base font-semibold leading-snug text-white">{item.name}</h3>
                <p className="mt-1 break-all font-mono text-xs text-slate-400">{item.barcode}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2 text-xs sm:text-sm">
                  <div><dt className="text-slate-500">Costo</dt><dd className="tabular-nums">{formatCurrency(Number(item.cost_price))}</dd></div>
                  <div><dt className="text-slate-500">Precio venta</dt><dd className="font-medium tabular-nums text-emerald-200">{formatCurrency(Number(item.sale_price))}</dd></div>
                  <div><dt className="text-slate-500">Stock</dt><dd className="tabular-nums">{Number(item.stock).toFixed(2)}</dd></div>
                  <div><dt className="text-slate-500">Categoría</dt><dd className="text-slate-300">{categoryName}</dd></div>
                </dl>
                <p className="mt-3 border-t border-slate-800 pt-2 text-xs text-slate-500">
                  {businessConfig.invoiceProductDescriptorLabel}: {descriptor}
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
