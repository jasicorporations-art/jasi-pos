import type { VercelRequest, VercelResponse } from "@vercel/node";
import { billingEnvMissingKeys } from "./_lib/billingEnv.js";
import { resolveSupabaseUrl } from "./_lib/supabaseAdmin.js";
import { tryPriceIds } from "./_lib/stripePlanMap.js";

/**
 * Diagnóstico sin secretos: qué variables ve el runtime de Vercel (solo presencia sí/no).
 * GET https://tu-dominio/api/health-billing-env
 */
export default function handler(req: VercelRequest, res: VercelResponse): void {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "HEAD") {
    res.status(200).end();
    return;
  }
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "use GET" });
    return;
  }

  const hasUrl = !!resolveSupabaseUrl();
  const prices = tryPriceIds();
  const missing = billingEnvMissingKeys();

  const present = {
    STRIPE_SECRET_KEY: !!process.env.STRIPE_SECRET_KEY?.trim(),
    STRIPE_PRICE_BRONZE_ID: !!process.env.STRIPE_PRICE_BRONZE_ID?.trim(),
    STRIPE_PRICE_SILVER_ID: !!process.env.STRIPE_PRICE_SILVER_ID?.trim(),
    supabase_project_url_configured: hasUrl,
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    /** La anon públic NO sirve como clave servidor (solo lectura JWT en cliente). */
    NEXT_PUBLIC_SUPABASE_ANON_KEY: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  };

  res.status(200).json({
    ok: missing.length === 0,
    missing_keys: missing,
    present_flags: present,
    price_pair_ok: !!prices,
    note:
      "Si falta SUPABASE_SERVICE_ROLE_KEY: Dashboard Supabase → Project Settings → API → service_role (secreta). Stripe: Productos → precio recurrente mensual → copiar price_..."
  });
}
