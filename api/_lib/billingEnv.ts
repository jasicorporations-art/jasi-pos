import { resolveSupabaseUrl } from "./supabaseAdmin.js";

/** Comprueba que existan las variables de entorno del checkout (sin exponer valores). */
export function billingEnvMissingKeys(): string[] {
  const missing: string[] = [];
  if (!process.env.STRIPE_SECRET_KEY?.trim()) missing.push("STRIPE_SECRET_KEY");
  if (!process.env.STRIPE_PRICE_BRONZE_ID?.trim()) missing.push("STRIPE_PRICE_BRONZE_ID");
  if (!process.env.STRIPE_PRICE_SILVER_ID?.trim()) missing.push("STRIPE_PRICE_SILVER_ID");
  if (!resolveSupabaseUrl()) missing.push("SUPABASE_URL ó NEXT_PUBLIC_SUPABASE_URL ó VITE_SUPABASE_URL");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    missing.push("SUPABASE_SERVICE_ROLE_KEY (Supabase Dashboard → Settings → API → service_role secret)");
  }
  return missing;
}
