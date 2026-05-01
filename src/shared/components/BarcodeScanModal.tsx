import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, ImageUp, Loader2, X } from "lucide-react";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onClose: () => void;
  onDecoded: (code: string) => void;
  title?: string;
};

/** Cámara (trasera cuando hay) + lectura desde foto (galería o imagen nueva). Lib: html5-qrcode. */
export function BarcodeScanModal({ open, onClose, onDecoded, title = "Escanear código" }: Props) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const elementId = rawId.length > 0 ? `barcode-mount-${rawId}` : `barcode-mount-${crypto.randomUUID().slice(0, 8)}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const runningRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const onDecodedRef = useRef(onDecoded);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onDecodedRef.current = onDecoded;
  }, [onDecoded]);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);

  const stopScanner = async () => {
    runningRef.current = false;
    if (!scannerRef.current) return;
    try {
      await scannerRef.current.stop();
    } catch {
      /* noop */
    }
    try {
      scannerRef.current.clear();
    } catch {
      /* noop */
    }
    scannerRef.current = null;
  };

  useEffect(() => {
    return () => {
      void stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- limpiar al desmontar
  }, []);

  useEffect(() => {
    if (!open) {
      void stopScanner();
      setStarting(false);
      setBusy(false);
      return;
    }

    let cancelled = false;

    (async () => {
      setBusy(true);
      setStarting(true);
      await stopScanner();

      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      if (cancelled || !document.getElementById(elementId)) {
        if (!cancelled) {
          toast.error("No se pudo abrir el escáner. Probá de nuevo.");
        }
        setStarting(false);
        setBusy(false);
        return;
      }

      try {
        const scanner = new Html5Qrcode(elementId);
        scannerRef.current = scanner;
        runningRef.current = true;

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 280, height: 220 }, aspectRatio: 1.777 },
          async (decodedText) => {
            if (!runningRef.current) return;
            const code = decodedText.trim();
            if (!code) return;
            runningRef.current = false;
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
            scannerRef.current = null;
            onDecodedRef.current(code);
            onCloseRef.current();
            toast.success("Código detectado");
          },
          () => undefined
        );
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : String(e);
          toast.error("No se pudo usar la cámara");
          toast.message(msg.toLowerCase().includes("permission") ? "Activá los permisos de cámara" : msg, {
            duration: 4500
          });
        }
      } finally {
        if (!cancelled) {
          setStarting(false);
          setBusy(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      void stopScanner();
      setStarting(false);
      setBusy(false);
    };
  }, [open, elementId]);

  async function onPickPhoto(file: File | null | undefined) {
    if (!file) return;

    await stopScanner();
    setBusy(true);

    try {
      if (!document.getElementById(elementId)) {
        toast.error("Abrí de nuevo “Escanear” antes de subir foto");
        return;
      }

      const scanner = new Html5Qrcode(elementId);

      try {
        const decoded = await scanner.scanFile(file, true);
        const code = decoded.trim();
        if (!code) {
          toast.error("No se detectó código en la imagen");
          return;
        }
        onDecodedRef.current(code);
        toast.success("Código leído desde la foto");
        onCloseRef.current();
      } finally {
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
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error(/decode|unable|unable to find/i.test(msg) ? "Probá mejor luz / enfoque u otra imagen" : "No se pudo leer la imagen");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleClose() {
    await stopScanner();
    onCloseRef.current();
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/85 pb-6 pt-10 backdrop-blur-sm sm:items-center sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative flex max-h-[min(94vh,720px)] w-[95vw] max-w-[95vw] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl sm:max-w-lg">
        <header className="flex items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div className="pr-8">
            <h2 className="text-lg font-semibold text-slate-50">{title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Códigos de barras o QR con el mismo valor. En foto, encuadrá bien el código.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            onClick={() => void handleClose()}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="relative min-h-[240px] flex-1 overflow-hidden bg-black p-3">
          {starting && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/80 text-white">
              <Loader2 className="h-8 w-8 animate-spin" />
              <p className="text-sm">Activando la cámara…</p>
            </div>
          )}
          <div
            id={elementId}
            className="mx-auto min-h-[220px] w-full max-w-md overflow-hidden rounded-xl border border-slate-700 bg-black"
          />
          {busy && !starting && (
            <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-xl bg-black/45">
              <Loader2 className="h-8 w-8 animate-spin text-white" />
            </div>
          )}
        </div>

        <footer className="space-y-2 border-t border-slate-800 p-4">
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.jpg,.jpeg,.png,.webp"
            capture="environment"
            className="hidden"
            onChange={(e) => void onPickPhoto(e.target.files?.[0])}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-50 transition hover:bg-slate-700 disabled:pointer-events-none disabled:opacity-40"
            >
              <ImageUp className="h-4 w-4" />
              Foto / galería
            </button>
            <div className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-center text-[11px] leading-snug text-slate-500">
              <Camera className="h-4 w-4 shrink-0 text-slate-400" />
              En celular suele usar la cámara trasera automático.
            </div>
          </div>
          <button
            type="button"
            className="w-full rounded-lg py-2 text-xs text-slate-500 underline-offset-2 hover:text-slate-400 hover:underline"
            onClick={() => void handleClose()}
          >
            Cerrar y pegar código manualmente
          </button>
        </footer>
      </div>
    </div>
  );
}
