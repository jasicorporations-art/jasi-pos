import "@/styles.css";

const isElectronDesktop =
  typeof window !== "undefined" && !!(window as Window & { electronAPI?: { isElectronDesktop?: boolean } }).electronAPI?.isElectronDesktop;

const hasSupabaseEnv =
  Boolean(import.meta.env.VITE_SUPABASE_URL?.trim()) &&
  Boolean(import.meta.env.VITE_SUPABASE_ANON_KEY?.trim());

/** En web, Vite sustituye VITE_* en el build; en Vercel deben existir en Environment Variables (Production). */
if (!isElectronDesktop && !hasSupabaseEnv) {
  const root = document.getElementById("root");
  if (root) {
    root.innerHTML = `
      <div style="min-height:100vh;background:#0a0a0a;color:#e5e5e5;font-family:system-ui,sans-serif;padding:2rem;max-width:40rem;margin:0 auto;line-height:1.5;">
        <h1 style="font-size:1.25rem;margin:0 0 1rem;">Falta configuración de Supabase</h1>
        <p style="opacity:.9;margin:0 0 1rem;">El build en Vercel no incluyó <code style="background:#262626;padding:.1rem .35rem;border-radius:4px;">VITE_SUPABASE_URL</code> ni <code style="background:#262626;padding:.1rem .35rem;border-radius:4px;">VITE_SUPABASE_ANON_KEY</code>. Vite solo inyecta esas variables si existen <strong>al compilar</strong> en los servidores de Vercel.</p>
        <ol style="margin:0 0 1rem;padding-left:1.25rem;">
          <li>Vercel → tu proyecto → <strong>Settings</strong> → <strong>Environment Variables</strong></li>
          <li>Añade para <strong>Production</strong> (y Preview si lo usás) las dos variables con los mismos nombres y valores que en tu <code style="background:#262626;padding:.1rem .35rem;border-radius:4px;">.env</code> local.</li>
          <li><strong>Redeploy</strong> (Deployments → ⋮ → Redeploy) para que el frontend se vuelva a compilar.</li>
        </ol>
        <p style="opacity:.75;font-size:.9rem;margin:0;">Desde terminal: <code style="background:#262626;padding:.1rem .35rem;border-radius:4px;">vercel env add VITE_SUPABASE_URL</code> y <code style="background:#262626;padding:.1rem .35rem;border-radius:4px;">vercel env add VITE_SUPABASE_ANON_KEY</code> (elegir Production).</p>
      </div>`;
  }
} else {
  void import("./bootstrap");
}
