import { Link } from "react-router-dom";

export function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-6 py-16">
        <p className="mb-3 inline-block w-fit rounded-full border border-blue-700/40 bg-blue-600/10 px-3 py-1 text-xs text-blue-300">
          JASI Supermarket Platform
        </p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl">
          Sistema POS empresarial para supermercados, ferreterías, repuestos y retail.
        </h1>
        <p className="mt-4 max-w-2xl text-slate-300">
          JASI integra ventas, inventario, clientes, facturación, contabilidad, reportes y operación offline en un solo
          software. Diseñado para velocidad de caja y control financiero en tiempo real.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="rounded-md bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-500" to="/login">
            Iniciar sesión
          </Link>
          <Link className="rounded-md border border-slate-700 bg-slate-900 px-5 py-3 font-semibold hover:bg-slate-800" to="/register">
            Crear cuenta
          </Link>
          <Link className="rounded-md border border-slate-700 bg-slate-900 px-5 py-3 font-semibold text-slate-200 hover:bg-slate-800" to="/download">
            Descargar app de escritorio
          </Link>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
          <article className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="font-semibold">POS de alta velocidad</h2>
            <p className="mt-2 text-sm text-slate-400">Escaneo por lector, cámara móvil y operación optimizada para filas largas.</p>
          </article>
          <article className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="font-semibold">Control financiero</h2>
            <p className="mt-2 text-sm text-slate-400">Libro diario, márgenes, impuestos y conciliación por método de pago.</p>
          </article>
          <article className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="font-semibold">SaaS multiempresa</h2>
            <p className="mt-2 text-sm text-slate-400">Roles, sucursales, historial de auditoría y personalización por giro.</p>
          </article>
        </div>
      </section>
    </main>
  );
}
