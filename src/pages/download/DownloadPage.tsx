import { ArrowLeft, Download, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/modules/auth/useAuth";
import { resolveDesktopDownloadUrls } from "@/config/desktopDownloads";

export function DownloadPage() {
  const { session } = useAuth();
  const { win, macDmg, macZip, releases } = resolveDesktopDownloadUrls();

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-12 text-slate-100">
      <div className="mx-auto max-w-xl">
        <p className="text-xs uppercase tracking-[0.2em] text-blue-400">JASI POS</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Descargar aplicación de escritorio</h1>
        <p className="mt-3 text-sm text-slate-400">
          Cliente oficial para Windows y macOS. Incluye base local SQLite, impresión de tickets y soporte para caja sin
          depender solo del navegador.
        </p>

        <div className="mt-8 space-y-4">
          <a
            href={win}
            className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-blue-700/60 hover:bg-slate-900"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-600/20 text-blue-300">
              <Download className="h-6 w-6" strokeWidth={1.75} />
            </span>
            <span className="flex-1 text-left">
              <span className="block font-semibold text-white">Windows (instalador)</span>
              <span className="block text-xs text-slate-500">JASI-POS-Windows-setup.exe · último release publicado</span>
            </span>
            <ExternalLink className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          </a>

          <a
            href={macDmg}
            className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-blue-700/60 hover:bg-slate-900"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-800 text-slate-200">
              <Download className="h-6 w-6" strokeWidth={1.75} />
            </span>
            <span className="flex-1 text-left">
              <span className="block font-semibold text-white">macOS (disco DMG)</span>
              <span className="block text-xs text-slate-500">JASI-POS-mac.dmg</span>
            </span>
            <ExternalLink className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          </a>

          <a
            href={macZip}
            className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-slate-700 hover:bg-slate-900"
          >
            <span className="flex-1 text-left">
              <span className="block text-sm font-medium text-slate-200">macOS (ZIP portable)</span>
              <span className="block text-xs text-slate-500">JASI-POS-mac.zip — alternativa al DMG</span>
            </span>
            <ExternalLink className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          </a>

          <a
            href={releases}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400 hover:border-slate-600 hover:text-slate-300"
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            Ver todas las versiones en GitHub (si la descarga directa falla)
          </a>
        </div>

        <section className="mt-10 rounded-xl border border-slate-800 bg-slate-900/40 p-5 text-xs leading-relaxed text-slate-500">
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Preguntas frecuentes</h2>
          <p className="mb-4">
            <strong className="text-slate-300">¿Funciona sin internet?</strong> En buena parte, sí: el POS guarda datos
            en local y puede seguir cobrando; para iniciar sesión, sincronizar con la nube, pagos Stripe o cargar cambios
            del servidor necesitás conexión. Cuando vuelva la red, los datos pendientes pueden sincronizarse (según
            colas y servidor).
          </p>
          <p>
            <strong className="text-slate-300">¿Cada cambio hay que volver a compilar el escritorio?</strong> Es distinto
            de Vercel: la versión Escritorio empaqueta la interfaz en el instalador. Si cambió la app y querés que los
            cajeros tengan la última pantalla dentro de Electron, hay que armar un <strong>nuevo instalador</strong>{" "}
            (<code className="text-slate-400">npm run electron:build</code>) y publicarlo (p. ej. GitHub Releases). La
            versión <strong>solo navegador</strong> en cambio se actualiza al redeploy en Vercel al recargar la página.
          </p>
        </section>

        <nav className="mt-10 flex flex-wrap items-center gap-4 border-t border-slate-800 pt-8 text-sm">
          {session ? (
            <>
              <Link
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-slate-200 hover:bg-slate-900"
                to="/pos"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver al POS
              </Link>
              <Link className="text-blue-400 hover:underline" to="/billing">
                Planes
              </Link>
            </>
          ) : (
            <>
              <Link
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-slate-200 hover:bg-slate-900"
                to="/"
              >
                <ArrowLeft className="h-4 w-4" />
                Inicio
              </Link>
              <Link className="text-blue-400 hover:underline" to="/login">
                Iniciar sesión
              </Link>
              <Link className="text-slate-400 hover:text-slate-200 hover:underline" to="/register">
                Crear cuenta
              </Link>
            </>
          )}
        </nav>
      </div>
    </main>
  );
}
