import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Banknote, CreditCard, LoaderCircle, Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Html5Qrcode } from "html5-qrcode";
import { useAuth } from "@/modules/auth/useAuth";
import { useBranch } from "@/modules/branch/useBranch";
import { useBusinessConfig } from "@/modules/business/useBusinessConfig";
import { useCompany } from "@/modules/company/useCompany";
import { useCurrencyFormatting } from "@/modules/currency/CurrencyFormattingProvider";
import { paymentService } from "@/modules/payments/PaymentService";
import { buildReceiptTaxSnapshots } from "@/modules/print/buildReceiptTaxSnapshots";
import { buildThermalReceiptFromSale } from "@/modules/print/buildThermalReceiptPayload";
import { loadPrinterSettings } from "@/modules/print/printerSettingsStorage";
import { printThermalReceiptModel } from "@/modules/print/thermalPrintOrchestrator";
import { Customer, CustomerSelector } from "@/pages/pos/components/CustomerSelector";
import type { ReceiptCustomerSnapshot } from "@/modules/pos/types";
import { usePos } from "@/modules/pos/usePos";
import { UpgradeLimitModal } from "@/modules/subscription/UpgradeLimitModal";
import { usePlanLimits } from "@/modules/subscription/usePlanLimits";

function receiptSnapshotFromCustomer(c: Customer | null): ReceiptCustomerSnapshot | null {
  if (!c) return null;
  const nombre = (c.nombre_completo_o_razon_social ?? "").trim();
  if (!nombre) return null;
  return {
    nombre,
    identificacion_fiscal: c.identificacion_fiscal ?? null,
    direccion: c.direccion ?? null,
    telefono: c.telefono ?? null
  };
}

const QUICK_CATEGORIES = [
  "Abarrotes",
  "Bebidas",
  "Lácteos",
  "Panadería",
  "Limpieza",
  "Snacks"
];

/** id estable: Html5Qrcode se engancha al nodo tras montar el modal (no antes). */
const POS_SCANNER_REGION_ID = "phone-scanner-region";

export function POSView() {
  const { session } = useAuth();
  const { activeCompanyId, memberships } = useCompany();
  const { formatCurrency } = useCurrencyFormatting();
  const { activeBranchId, memberships: branchMemberships } = useBranch();
  const businessConfig = useBusinessConfig();
  const pos = usePos();
  const { fiscalInvoicing, snapshot } = usePlanLimits();
  const [fiscalUpgradeOpen, setFiscalUpgradeOpen] = useState(false);
  const scannerRef = useRef<HTMLInputElement>(null);
  const [barcode, setBarcode] = useState("");
  /** Misma cadena que el input, actualizada en onChange (evita carrera lector USB + Enter vs estado React). */
  const barcodeLiveRef = useRef("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "mixed">("cash");
  const [paymentReference, setPaymentReference] = useState("");
  const [mixedCashAmount, setMixedCashAmount] = useState("");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [isCameraScanning, setIsCameraScanning] = useState(false);
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);
  const [isQuickManualOpen, setIsQuickManualOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [manualQuantity, setManualQuantity] = useState("1");
  const [manualBarcode, setManualBarcode] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [invoiceType, setInvoiceType] = useState<"ticket_simple" | "factura_fiscal">("ticket_simple");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const cameraScannerRef = useRef<Html5Qrcode | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const posRef = useRef(pos);
  posRef.current = pos;

  const totalNumber = useMemo(() => pos.total(), [pos, pos.cart]);
  const companyCurrency = useMemo(() => {
    const c = memberships.find((m) => m.company_id === activeCompanyId)?.company?.currency_code;
    return typeof c === "string" && c.trim() ? c.trim().toUpperCase() : "DOP";
  }, [memberships, activeCompanyId]);
  const shouldLockScannerFocus = !isCameraModalOpen && !isPaymentOpen && !isManualAddOpen && !isQuickManualOpen;

  const forceFocus = () => {
    if (!shouldLockScannerFocus) return;
    const active = document.activeElement as HTMLElement | null;
    if (
      active &&
      active !== scannerRef.current &&
      (active.tagName === "INPUT" ||
        active.tagName === "TEXTAREA" ||
        active.tagName === "SELECT" ||
        active.tagName === "BUTTON" ||
        active.tagName === "A" ||
        active.getAttribute("role") === "combobox" ||
        active.isContentEditable)
    ) {
      return;
    }
    if (document.activeElement !== scannerRef.current) {
      scannerRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!shouldLockScannerFocus) return;
    forceFocus();
    const interval = window.setInterval(forceFocus, 900);
    return () => window.clearInterval(interval);
  }, [shouldLockScannerFocus]);

  useEffect(() => {
    if (!fiscalInvoicing && invoiceType === "factura_fiscal") {
      setInvoiceType("ticket_simple");
    }
  }, [fiscalInvoicing, invoiceType]);

  useEffect(() => {
    const syncInterval = setInterval(() => {
      if (!activeCompanyId || !activeBranchId) return;
      pos.syncPendingSales(activeCompanyId, activeBranchId).catch(() => undefined);
    }, 10_000);
    const onlineListener = () => {
      setIsOnline(true);
      if (activeCompanyId && activeBranchId) {
        pos.syncPendingSales(activeCompanyId, activeBranchId).catch(() => undefined);
      }
      setStatus("Conexion restablecida. Sincronizando ventas pendientes...");
    };
    const offlineListener = () => {
      setIsOnline(false);
      setStatus("Sin conexion. Las ventas se guardaran localmente.");
    };

    const keyListener = (event: KeyboardEvent) => {
      if (event.key === "F12") {
        event.preventDefault();
        void onCheckout("cash");
      }
      if (event.key === "F5") {
        event.preventDefault();
        pos.clearCart();
        setStatus("Nueva venta iniciada");
      }
      if (event.key === "Escape") {
        event.preventDefault();
        pos.clearCart();
        setBarcode("");
        barcodeLiveRef.current = "";
        setSearch("");
        setStatus("Venta cancelada");
      }
      if (shouldLockScannerFocus) {
        forceFocus();
      }
    };

    window.addEventListener("keydown", keyListener);
    window.addEventListener("online", onlineListener);
    window.addEventListener("offline", offlineListener);
    return () => {
      clearInterval(syncInterval);
      window.removeEventListener("keydown", keyListener);
      window.removeEventListener("online", onlineListener);
      window.removeEventListener("offline", offlineListener);
    };
  }, [activeBranchId, activeCompanyId, pos, shouldLockScannerFocus]);

  async function onScan(event: FormEvent) {
    event.preventDefault();
    const raw =
      (scannerRef.current?.value ?? barcodeLiveRef.current ?? barcode).trim();
    try {
      if (!activeCompanyId) throw new Error("Debes seleccionar una empresa");
      if (!raw) {
        toast.message("Escribí el código en el cuadro (lector USB o teclado) o usá «Escanear con cámara».", {
          duration: 5000
        });
        return;
      }
      await pos.addByBarcode(activeCompanyId, raw);
      setBarcode("");
      barcodeLiveRef.current = "";
      setStatus("Producto agregado");
      toast.success("Producto escaneado");
      void new Audio("data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=").play().catch(() => undefined);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Error al escanear");
      toast.error("No se pudo agregar el producto");
    } finally {
      forceFocus();
    }
  }

  function addManualProductToCart() {
    const name = manualName.trim();
    const price = Number(manualPrice);
    const quantity = Number(manualQuantity);
    if (!name) {
      toast.error("Nombre del producto es obligatorio");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      toast.error("Precio inválido");
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error("Cantidad inválida");
      return;
    }
    pos.addManualItem({
      name,
      unitPrice: price,
      quantity,
      barcode: manualBarcode || undefined
    });
    setManualName("");
    setManualPrice("");
    setManualQuantity("1");
    setManualBarcode("");
    setIsManualAddOpen(false);
    setIsCameraModalOpen(false);
    setStatus("Producto manual agregado al carrito");
    toast.success("Producto manual agregado");
    forceFocus();
  }

  function openCameraScannerModal() {
    if (!activeCompanyId) {
      setStatus("Debes seleccionar una empresa");
      toast.error("Seleccioná una empresa primero");
      return;
    }
    setIsCameraModalOpen(true);
    setIsCameraScanning(true);
  }

  useEffect(() => {
    if (!isCameraModalOpen || !activeCompanyId) return;

    let cancelled = false;

    (async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      if (cancelled) return;

      if (!document.getElementById(POS_SCANNER_REGION_ID)) {
        toast.error("No se pudo preparar la cámara. Cerrá y abrí de nuevo.");
        setIsCameraModalOpen(false);
        setIsCameraScanning(false);
        return;
      }

      try {
        const scanner = new Html5Qrcode(POS_SCANNER_REGION_ID);
        cameraScannerRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 260, height: 180 }, aspectRatio: 1.77 },
          async (decodedText) => {
            const code = decodedText.trim();
            if (!code) return;
            try {
              await scanner.stop();
            } catch {
              /* noop */
            }
            try {
              scanner.clear();
            } catch {
              /* noop */
            }
            cameraScannerRef.current = null;
            setIsCameraModalOpen(false);
            setIsCameraScanning(false);
            try {
              await posRef.current.addByBarcode(activeCompanyId, code);
              setStatus(`Producto escaneado por cámara (${code})`);
              toast.success("Escaneo por cámara exitoso");
            } catch (err) {
              setStatus(err instanceof Error ? err.message : "Error al agregar producto");
              toast.error("No se pudo agregar el producto");
            }
            forceFocus();
          },
          () => undefined
        );
        if (!cancelled) setIsCameraScanning(false);
      } catch (error) {
        if (!cancelled) {
          setStatus(error instanceof Error ? error.message : "Error escaneando con cámara");
          toast.error("No se pudo escanear con cámara");
          setIsCameraModalOpen(false);
          setIsCameraScanning(false);
          const s = cameraScannerRef.current;
          cameraScannerRef.current = null;
          if (s) {
            try {
              await s.stop();
            } catch {
              /* noop */
            }
            try {
              s.clear();
            } catch {
              /* noop */
            }
          }
        }
      }
      forceFocus();
    })();

    return () => {
      cancelled = true;
      const s = cameraScannerRef.current;
      cameraScannerRef.current = null;
      if (s) {
        void s.stop().catch(() => undefined);
        try {
          s.clear();
        } catch {
          /* noop */
        }
      }
    };
  }, [isCameraModalOpen, activeCompanyId]);

  async function stopUniversalCameraScanner() {
    setIsCameraModalOpen(false);
    setIsCameraScanning(false);
    if (cameraScannerRef.current) {
      try {
        await cameraScannerRef.current.stop();
      } catch {
        // noop
      }
      try {
        cameraScannerRef.current.clear();
      } catch {
        // noop
      }
      cameraScannerRef.current = null;
    }
  }

  async function scanFromImageFile(file: File) {
    if (!activeCompanyId) {
      setStatus("Debes seleccionar una empresa");
      return;
    }
    try {
      setIsCameraScanning(true);
      const existing = cameraScannerRef.current;
      if (existing) {
        try {
          await existing.stop();
        } catch {
          /* noop */
        }
        try {
          existing.clear();
        } catch {
          /* noop */
        }
        cameraScannerRef.current = null;
      }
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      if (!document.getElementById(POS_SCANNER_REGION_ID)) {
        toast.error("Abrí el escáner con cámara antes de subir la foto.");
        return;
      }
      const scanner = new Html5Qrcode(POS_SCANNER_REGION_ID);
      cameraScannerRef.current = scanner;
      const decoded = await scanner.scanFile(file, true);
      const code = decoded.trim();
      if (!code) {
        toast.error("No se detectó código en la imagen");
        return;
      }
      await posRef.current.addByBarcode(activeCompanyId, code);
      setStatus(`Producto escaneado por imagen (${code})`);
      toast.success("Escaneo por imagen exitoso");
      await stopUniversalCameraScanner();
      forceFocus();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "No se pudo leer la imagen");
      toast.error("No se pudo leer código desde imagen");
    } finally {
      setIsCameraScanning(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  }

  useEffect(() => {
    return () => {
      if (cameraScannerRef.current) {
        void cameraScannerRef.current.stop().catch(() => undefined);
      }
    };
  }, []);

  async function onCheckout(paymentMethod: "cash" | "card" | "mixed") {
    if (!session?.user.id) return;
    if (!activeCompanyId || !activeBranchId) {
      setStatus("Selecciona empresa y sucursal antes de cobrar.");
      return;
    }
    if (invoiceType === "factura_fiscal" && !fiscalInvoicing) {
      setStatus("Facturación fiscal no incluida en tu plan.");
      toast.error("Actualizá tu plan para factura fiscal");
      setFiscalUpgradeOpen(true);
      return;
    }
    if (invoiceType === "factura_fiscal" && !selectedCustomer) {
      setStatus("Para factura fiscal debes seleccionar un cliente.");
      toast.error("Selecciona cliente para factura fiscal");
      return;
    }
    const cartSnapshot = [...pos.cart];
    const totalNum = totalNumber;
    const cashAmount = paymentMethod === "cash" ? totalNum : paymentMethod === "mixed" ? Number(mixedCashAmount || 0) : 0;
    const cardAmount = paymentMethod === "card" ? totalNum : paymentMethod === "mixed" ? Math.max(0, totalNum - cashAmount) : 0;

    if (paymentMethod === "mixed" && (cashAmount <= 0 || cashAmount >= totalNum)) {
      setStatus("En pago mixto, efectivo debe ser mayor que 0 y menor al total.");
      toast.error("Monto mixto inválido");
      return;
    }

    setIsProcessingPayment(true);
    try {
      const paymentResult = await paymentService.process({
        amount: totalNum,
        method: paymentMethod,
        cashAmount,
        cardAmount,
        reference: paymentReference || undefined
      });

      const printerNow = loadPrinterSettings();
      const receiptTaxSnap = buildReceiptTaxSnapshots(totalNum, printerNow);
      const receiptCustomerSnap = receiptSnapshotFromCustomer(selectedCustomer);

      const saleId = await pos.checkout(
        activeCompanyId,
        activeBranchId,
        session.user.id,
        paymentMethod,
        cashAmount,
        cardAmount,
        paymentResult,
        selectedCustomer?.id ?? null,
        invoiceType,
        companyCurrency,
        receiptCustomerSnap,
        receiptTaxSnap ?? null
      );

      try {
        if (cartSnapshot.length > 0 && printerNow.autoPrintAfterSale) {
          const m = memberships.find((mem) => mem.company_id === activeCompanyId);
          const row = m?.company;
          const branchNameRow = branchMemberships.find((b) => b.branch_id === activeBranchId)?.branch.name;
          const model = buildThermalReceiptFromSale({
            saleId,
            currencyCode: companyCurrency,
            invoiceType,
            companyName: row?.name ?? "JASI",
            companyRnc: typeof row?.rnc === "string" ? row.rnc : null,
            companyAddress: typeof row?.address === "string" ? row.address : null,
            companyPhone: typeof row?.phone === "string" ? row.phone : null,
            branchName: branchNameRow ?? undefined,
            customer: selectedCustomer,
            cart: cartSnapshot,
            grandTotal: totalNum,
            paymentMethod,
            printerSettings: printerNow
          });
          await printThermalReceiptModel(model, {
            forceSilent: typeof window !== "undefined" && !!window.electronAPI?.printHtmlSilent
          });
        }
      } catch (printErr) {
        toast.warning(printErr instanceof Error ? printErr.message : "No se imprimió el ticket", { duration: 5000 });
      }

      setStatus(`Venta procesada: ${saleId}`);
      setPaymentReference("");
      setMixedCashAmount("");
      setPaymentMethod("cash");
      setSelectedCustomer(null);
      setInvoiceType("ticket_simple");
      forceFocus();
    } finally {
      setIsProcessingPayment(false);
    }
  }

  return (
    <div className="relative w-full max-w-[100vw] overflow-x-hidden pb-[calc(10rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="flex flex-col gap-3 lg:grid lg:h-[calc(100dvh-8rem)] lg:grid-cols-12 lg:gap-4">
      <section className="hidden rounded-lg bg-slate-900 p-3 text-white lg:col-span-2 lg:block">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-300">Categorías rápidas</h2>
        <div className="space-y-2">
          {QUICK_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className="w-full rounded bg-slate-800 p-2 text-left hover:bg-slate-700"
              onClick={() => {
                setSearch(category);
                if (!activeCompanyId) return;
                void pos.searchProduct(activeCompanyId, category);
                forceFocus();
              }}
            >
              {category}
            </button>
          ))}
        </div>
        <Link
          to="/admin/sales-history"
          className="mt-4 flex w-full items-center justify-center gap-2 rounded border border-slate-700 bg-slate-800 px-3 py-2 text-center text-xs font-medium text-blue-300 hover:bg-slate-700 hover:text-blue-200"
        >
          Ventas recientes / re-imprimir
        </Link>
      </section>

      <section className="flex min-h-0 flex-col gap-3 rounded-lg bg-slate-900 p-3 sm:p-4 lg:col-span-7">
        <div className="mb-1 lg:mb-3">
          <CustomerSelector selectedCustomer={selectedCustomer} onSelectCustomer={setSelectedCustomer} />
        </div>
        <form className="mb-2 flex flex-col gap-2 lg:mb-3" onSubmit={onScan}>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <input
              ref={scannerRef}
              className="min-h-11 min-w-0 flex-1 rounded border border-slate-700 bg-slate-800 px-3 py-2.5 text-base text-white sm:text-sm"
              placeholder="Código de barras (lector USB o pegar aquí)"
              value={barcode}
              onChange={(e) => {
                const v = e.target.value;
                barcodeLiveRef.current = v;
                setBarcode(v);
              }}
              onBlur={() => setTimeout(forceFocus, 0)}
            />
            <button type="submit" className="min-h-11 shrink-0 touch-manipulation rounded bg-emerald-600 px-4 py-2.5 text-sm font-semibold sm:px-4">
              Agregar
            </button>
            <button
              className="min-h-11 shrink-0 touch-manipulation rounded bg-amber-700 px-4 py-2.5 text-sm font-semibold"
              onClick={() => setIsQuickManualOpen((v) => !v)}
              type="button"
            >
              Agregar manual
            </button>
            <button
              className="min-h-11 shrink-0 touch-manipulation rounded bg-blue-700 px-4 py-2.5 text-sm font-semibold"
              onClick={() => openCameraScannerModal()}
              type="button"
            >
              {isCameraScanning ? "Escaneando..." : "Escanear con cámara"}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            <strong className="text-slate-400">Agregar</strong> usa solo el texto del cuadro (lector que “escribe” el código +
            Enter, o pegás el código y tocás Agregar). La <strong className="text-slate-400">cámara</strong> agrega al leer el
            código, sin pasar por este botón.
          </p>
        </form>

        <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:thin] lg:hidden [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-700">
          {QUICK_CATEGORIES.map((category) => (
            <button
              key={`m-${category}`}
              type="button"
              className="touch-manipulation shrink-0 rounded-full border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium whitespace-nowrap text-slate-100 active:bg-slate-700"
              onClick={() => {
                setSearch(category);
                if (!activeCompanyId) return;
                void pos.searchProduct(activeCompanyId, category);
                forceFocus();
              }}
            >
              {category}
            </button>
          ))}
        </div>

        {isQuickManualOpen && (
          <div className="mb-3 grid grid-cols-1 gap-2 rounded border border-slate-800 bg-slate-950 p-3 sm:grid-cols-2">
            <input
              className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white sm:col-span-2"
              placeholder="Nombre del producto manual"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
            />
            <input
              className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white"
              type="number"
              min="0"
              step="0.01"
              placeholder="Precio"
              value={manualPrice}
              onChange={(e) => setManualPrice(e.target.value)}
            />
            <input
              className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white"
              type="number"
              min="1"
              step="1"
              placeholder="Unidades"
              value={manualQuantity}
              onChange={(e) => setManualQuantity(e.target.value)}
            />
            <input
              className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white sm:col-span-2"
              placeholder="Código opcional"
              value={manualBarcode}
              onChange={(e) => setManualBarcode(e.target.value)}
            />
            <button
              className="rounded bg-emerald-700 px-3 py-2 text-sm font-semibold"
              onClick={() => {
                addManualProductToCart();
                setIsQuickManualOpen(false);
              }}
              type="button"
            >
              Agregar al carrito
            </button>
            <button
              className="rounded border border-slate-700 bg-slate-800 px-3 py-2 text-sm"
              onClick={() => setIsQuickManualOpen(false)}
              type="button"
            >
              Cancelar
            </button>
          </div>
        )}

        <input
          className="mb-3 min-h-11 w-full rounded border border-slate-700 bg-slate-800 px-3 py-2 text-base text-white sm:text-sm"
          placeholder={businessConfig.productSearchPlaceholder}
          value={search}
          onChange={async (e) => {
            const value = e.target.value;
            setSearch(value);
            if (!activeCompanyId) return;
            await pos.searchProduct(activeCompanyId, value);
          }}
        />

        {pos.quickSearchResults.length > 0 && (
          <div className="mb-3 max-h-28 overflow-auto rounded border border-slate-700">
            {pos.quickSearchResults.map((product) => (
              <button
                className="block min-h-11 w-full touch-manipulation border-b border-slate-800 px-3 py-2 text-left text-sm text-white hover:bg-slate-800 sm:text-base"
                key={product.id}
                onClick={() => pos.addProduct(product)}
                type="button"
              >
                {product.name} - {formatCurrency(product.sale_price)}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 lg:hidden">
          <button
            type="button"
            className="touch-manipulation rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 min-h-11"
            onClick={() => {
              pos.clearCart();
              setStatus("Nueva venta iniciada");
              forceFocus();
            }}
          >
            Nueva venta
          </button>
          <button
            type="button"
            className="touch-manipulation rounded-lg border border-red-900/60 bg-red-950/70 px-4 py-2.5 text-sm font-semibold text-red-100 min-h-11"
            onClick={() => {
              pos.clearCart();
              setBarcode("");
              barcodeLiveRef.current = "";
              setSearch("");
              setStatus("Venta cancelada");
              forceFocus();
            }}
          >
            Cancelar
          </button>
          <Link
            to="/admin/sales-history"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-center text-xs font-medium text-blue-300"
          >
            Re-imprimir
          </Link>
        </div>

        <p className="text-sm font-semibold text-slate-300 lg:hidden [font-size:var(--jasi-text-title,1.125rem)]">Carrito</p>

        <div className="max-h-[min(42vh,22rem)] min-h-[8rem] space-y-2 overflow-y-auto overscroll-contain lg:max-h-[58vh] lg:min-h-0">
          {pos.cart.map((item) => {
            const lowStock = item.stock - item.quantity <= item.minStock;
            const lineTotal = (item.unitPrice - item.discount) * item.quantity;
            return (
              <article
                className={`rounded-lg border border-slate-700/80 p-3 lg:grid lg:grid-cols-12 lg:items-center lg:gap-2 lg:border-0 lg:p-2 ${
                  lowStock ? "bg-red-900/55 ring-1 ring-red-500 lg:bg-red-900/60" : "bg-slate-800/95 lg:bg-slate-800"
                }`}
                key={item.productId}
              >
                <div className="min-w-0 lg:col-span-4">
                  <p className="text-sm font-medium text-white sm:text-base">{item.name}</p>
                  <p className="mt-0.5 text-xs text-slate-400">Stock disponible: {item.stock}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 lg:col-span-8 lg:mt-0 lg:justify-end lg:gap-2">
                  <div className="flex items-center gap-1 rounded-lg bg-slate-900/70 p-1">
                    <button
                      type="button"
                      aria-label="Reducir cantidad"
                      className="inline-flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-md bg-slate-700 text-white hover:bg-slate-600"
                      onClick={() => {
                        if (item.quantity <= 1) pos.removeLine(item.productId);
                        else pos.setQuantity(item.productId, item.quantity - 1);
                      }}
                    >
                      <Minus className="h-5 w-5" strokeWidth={2} />
                    </button>
                    <span className="min-w-[2rem] px-2 text-center text-base font-semibold tabular-nums text-white">{item.quantity}</span>
                    <button
                      type="button"
                      aria-label="Aumentar cantidad"
                      className="inline-flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-md bg-slate-700 text-white hover:bg-slate-600"
                      onClick={() => pos.setQuantity(item.productId, item.quantity + 1)}
                    >
                      <Plus className="h-5 w-5" strokeWidth={2} />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-wrap items-center gap-2 lg:flex-initial">
                    <label className="sr-only lg:not-sr-only lg:text-xs text-slate-500">Dto.</label>
                    <input
                      className="h-11 w-24 min-w-[5rem] rounded border border-slate-600 bg-slate-700 px-2 text-center text-sm text-white lg:h-9 lg:w-full lg:max-w-[5rem]"
                      type="number"
                      min={0}
                      step="0.01"
                      aria-label="Descuento por unidad"
                      value={item.discount}
                      onChange={(e) => pos.setDiscount(item.productId, Number(e.target.value))}
                    />
                    <span className="ml-auto text-base font-semibold tabular-nums text-white font-mono-premium lg:col-span-2 lg:w-24 lg:text-right lg:text-sm">
                      {formatCurrency(lineTotal)}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label={`Quitar ${item.name}`}
                    className="inline-flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-lg border border-red-900/50 bg-red-950/70 text-red-200 hover:bg-red-900/60"
                    onClick={() => pos.removeLine(item.productId)}
                  >
                    <Trash2 className="h-5 w-5" strokeWidth={1.75} />
                  </button>
                </div>

                {lowStock && (
                  <div className="mt-2 text-xs font-semibold text-red-300 lg:col-span-12">
                    Alerta: stock en mínimo (actual {item.stock - item.quantity}, mínimo {item.minStock})
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <aside className="hidden flex-col rounded-lg bg-slate-900 p-4 text-white lg:col-span-3 lg:flex">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-300">Total</h2>
        <p className="mb-4 font-mono-premium text-4xl font-extrabold leading-none xl:text-6xl">
          {formatCurrency(totalNumber)}
        </p>

        <div className="space-y-2">
          <button className="min-h-11 w-full rounded bg-emerald-600 p-3 text-sm font-semibold touch-manipulation" onClick={() => setIsPaymentOpen(true)}>
            Efectivo (F12)
          </button>
          <button className="min-h-11 w-full rounded bg-blue-700 p-3 text-sm font-semibold touch-manipulation" onClick={() => void onCheckout("card")}>
            Tarjeta
          </button>
          <button className="min-h-11 w-full rounded bg-indigo-700 p-3 text-sm font-semibold touch-manipulation" onClick={() => void onCheckout("mixed")}>
            Mixto
          </button>
          <button
            className="min-h-11 w-full rounded bg-slate-700 p-3 text-sm font-semibold touch-manipulation"
            onClick={() => {
              pos.clearCart();
              setStatus("Nueva venta iniciada");
              forceFocus();
            }}
          >
            Nueva venta (F5)
          </button>
          <button
            className="min-h-11 w-full rounded bg-red-700 p-3 text-sm font-semibold touch-manipulation"
            onClick={() => {
              pos.clearCart();
              setBarcode("");
              barcodeLiveRef.current = "";
              setSearch("");
              setStatus("Venta cancelada");
              forceFocus();
            }}
          >
            Cancelar (ESC)
          </button>
        </div>

        {status && <p className="mt-4 text-sm text-emerald-300">{status}</p>}
        {!isOnline && (
          <p className="mt-2 rounded bg-amber-900/50 p-2 text-xs font-semibold text-amber-300">
            Modo offline activo: ventas se guardan localmente y se sincronizan al reconectar.
          </p>
        )}
      </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/96 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md lg:hidden">
        {status ? <p className="mb-2 line-clamp-2 text-center text-[11px] text-emerald-400/95">{status}</p> : null}
        {!isOnline ? (
          <p className="mb-2 rounded bg-amber-900/40 px-2 py-1 text-center text-[10px] font-semibold text-amber-200">Offline · ventas locales</p>
        ) : null}
        <div className="mx-auto flex max-w-lg items-end gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</p>
            <p className="truncate font-mono-premium text-xl font-extrabold tabular-nums text-white sm:text-2xl [font-size:clamp(1.125rem,3.8vw,1.5rem)]">
              {formatCurrency(totalNumber)}
            </p>
          </div>
          <button
            type="button"
            className="min-h-[3rem] shrink-0 touch-manipulation rounded-xl bg-emerald-600 px-6 py-3 text-base font-bold text-white shadow-lg shadow-emerald-950/30"
            onClick={() => setIsPaymentOpen(true)}
          >
            Cobrar
          </button>
        </div>
        <div className="mx-auto mt-2 grid max-w-lg grid-cols-2 gap-2">
          <button
            type="button"
            className="min-h-11 touch-manipulation rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white"
            onClick={() => void onCheckout("card")}
          >
            Tarjeta directa
          </button>
          <button
            type="button"
            className="min-h-11 touch-manipulation rounded-lg bg-indigo-700 py-2.5 text-xs font-semibold text-white"
            onClick={() => {
              setPaymentMethod("mixed");
              setIsPaymentOpen(true);
            }}
          >
            Mixto (modal)
          </button>
        </div>
      </div>

      {isPaymentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4">
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="max-h-[min(92dvh,840px)] w-[95vw] max-w-[95vw] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 text-white shadow-2xl sm:max-w-lg sm:p-6"
          >
            <h3 className="text-lg font-semibold sm:text-xl [font-size:var(--jasi-text-title,1.25rem)]">Confirmar pago</h3>
            <p className="mt-1 text-sm text-slate-400">Total a cobrar</p>
            <p className="mt-1 font-mono-premium text-3xl font-extrabold sm:text-5xl [font-size:clamp(1.75rem,6vw,3rem)]">
              {formatCurrency(totalNumber)}
            </p>
            <div className="mt-3 rounded border border-slate-800 bg-slate-800/40 p-3 text-sm">
              <p className="text-slate-300">Tipo de documento</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  className={`rounded p-2 text-sm ${invoiceType === "ticket_simple" ? "bg-blue-700" : "bg-slate-700"}`}
                  onClick={() => setInvoiceType("ticket_simple")}
                  type="button"
                >
                  Ticket simple
                </button>
                <button
                  type="button"
                  className={`rounded p-2 text-sm ${invoiceType === "factura_fiscal" ? "bg-blue-700" : fiscalInvoicing ? "bg-slate-700" : "bg-slate-800 opacity-50"}`}
                  disabled={!fiscalInvoicing}
                  onClick={() => {
                    if (!fiscalInvoicing) setFiscalUpgradeOpen(true);
                    else setInvoiceType("factura_fiscal");
                  }}
                >
                  Factura fiscal/empresarial
                </button>
              </div>
              {invoiceType === "factura_fiscal" && (
                <p className="mt-2 text-xs text-amber-300">
                  {selectedCustomer
                    ? `Cliente: ${selectedCustomer.nombre_completo_o_razon_social}`
                    : "Selecciona un cliente para emitir factura empresarial."}
                </p>
              )}
            </div>
            <div className="mt-3 rounded border border-slate-800 bg-slate-800/40 p-3 text-sm">
              <p className="text-slate-300">Método de pago</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button className={`rounded p-2 ${paymentMethod === "cash" ? "bg-blue-700" : "bg-slate-700"}`} onClick={() => setPaymentMethod("cash")} type="button">
                  <Banknote className="mx-auto mb-1 h-4 w-4" />
                  Efectivo
                </button>
                <button className={`rounded p-2 ${paymentMethod === "card" ? "bg-blue-700" : "bg-slate-700"}`} onClick={() => setPaymentMethod("card")} type="button">
                  <CreditCard className="mx-auto mb-1 h-4 w-4" />
                  Tarjeta
                </button>
                <button className={`rounded p-2 ${paymentMethod === "mixed" ? "bg-blue-700" : "bg-slate-700"}`} onClick={() => setPaymentMethod("mixed")} type="button">
                  <CreditCard className="mx-auto mb-1 h-4 w-4" />
                  Mixto
                </button>
              </div>

              {(paymentMethod === "card" || paymentMethod === "mixed") && (
                <input
                  className="mt-2 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm"
                  placeholder="Número de referencia / voucher (opcional)"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                />
              )}

              {paymentMethod === "mixed" && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input
                    className="rounded border border-slate-700 bg-slate-900 p-2 text-sm"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Monto en efectivo"
                    value={mixedCashAmount}
                    onChange={(e) => setMixedCashAmount(e.target.value)}
                  />
                  <div className="rounded border border-slate-700 bg-slate-900 p-2 text-sm">
                    Tarjeta: {formatCurrency(Math.max(0, totalNumber - Number(mixedCashAmount || 0)))}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                className="rounded-lg bg-emerald-600 px-4 py-3 font-semibold"
                onClick={() => {
                  void onCheckout(paymentMethod);
                  setIsPaymentOpen(false);
                }}
                disabled={isProcessingPayment}
              >
                Efectivo
              </button>
              <button
                className="rounded-lg bg-blue-700 px-4 py-3 font-semibold sm:col-span-2"
                onClick={() => {
                  void onCheckout(paymentMethod);
                  setIsPaymentOpen(false);
                }}
                disabled={isProcessingPayment}
              >
                {isProcessingPayment ? (
                  <span className="inline-flex items-center gap-2">
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                    Procesando pago...
                  </span>
                ) : (
                  "Confirmar pago"
                )}
              </button>
            </div>
            <button className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3" onClick={() => setIsPaymentOpen(false)}>
              Cancelar
            </button>
          </motion.div>
        </div>
      )}
      {isCameraModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-sm sm:p-4">
          <div className="max-h-[min(94dvh,800px)] w-[95vw] max-w-[95vw] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-3 sm:max-w-xl sm:p-4">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <h3 className="text-base font-semibold text-white sm:text-lg">Escanear producto con cámara</h3>
              <div className="flex flex-wrap gap-2 sm:justify-end">
                <button
                  className="min-h-10 touch-manipulation rounded border border-slate-700 px-3 py-2 text-xs text-slate-200 sm:text-sm"
                  onClick={() => imageInputRef.current?.click()}
                  type="button"
                >
                  Subir foto
                </button>
                <button
                  className="min-h-10 touch-manipulation rounded border border-slate-700 px-3 py-2 text-xs text-slate-200 sm:text-sm"
                  onClick={() => setIsManualAddOpen((v) => !v)}
                  type="button"
                >
                  Agregar manualmente
                </button>
                <button
                  className="min-h-10 touch-manipulation rounded border border-slate-700 px-3 py-2 text-xs text-slate-200 sm:text-sm"
                  type="button"
                  onClick={() => void stopUniversalCameraScanner()}
                >
                  Cerrar
                </button>
              </div>
            </div>
            {isManualAddOpen && (
              <div className="mb-3 grid grid-cols-1 gap-2 rounded border border-slate-800 bg-slate-950 p-3 sm:grid-cols-2">
                <input
                  className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white sm:col-span-2"
                  placeholder="Nombre del producto"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                />
                <input
                  className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Precio"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                />
                <input
                  className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Unidades"
                  value={manualQuantity}
                  onChange={(e) => setManualQuantity(e.target.value)}
                />
                <input
                  className="rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white sm:col-span-2"
                  placeholder="Código opcional"
                  value={manualBarcode}
                  onChange={(e) => setManualBarcode(e.target.value)}
                />
                <button
                  className="rounded bg-emerald-700 px-3 py-2 text-sm font-semibold sm:col-span-2"
                  onClick={addManualProductToCart}
                  type="button"
                >
                  Agregar al carrito
                </button>
              </div>
            )}
            <input
              ref={imageInputRef}
              className="hidden"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void scanFromImageFile(file);
              }}
            />
            <div
              id={POS_SCANNER_REGION_ID}
              className="min-h-[240px] w-full overflow-hidden rounded-lg bg-black"
            />
            <p className="mt-2 text-xs text-slate-400">
              Apunta al código de barras y mantén el teléfono estable.
            </p>
          </div>
        </div>
      )}

      <UpgradeLimitModal
        open={fiscalUpgradeOpen}
        onOpenChange={setFiscalUpgradeOpen}
        currentPlan={snapshot?.planType ?? "starter"}
        recommendedPlan="bronze"
        title="Facturación fiscal con el Plan Bronce"
        description="El plan Starter usa ticket simple y reportes del día. Para factura fiscal necesitás Bronce ($25/mes) o superior: facturas listas para tu gestoría y soporte por email."
      />
    </div>
  );
}
