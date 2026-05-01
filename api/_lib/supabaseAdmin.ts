import { createClient } from "@supabase/supabase-js";

/** URL/API del proyecto (misma que en Dashboard). Preferí SUPABASE_URL en Vercel; caemos a NEXT_PUBLIC_* por proyectos tipo Next migrados. */
export function resolveSupabaseUrl(): string | undefined {
  return (
    process.env.SUPABASE_URL?.trim() ||
    process.env.VITE_SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  );
}

export function getSupabaseAdmin() {
  const url = resolveSupabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "Configurá en Vercel (servidor): SUPABASE_URL o NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (service_role, no anon)."
    );
  }
  return createClient(url, key, { auth: { persistSession: false } });
}
