import type { VercelRequest, VercelResponse } from "@vercel/node";
import { billingEnvMissingKeys } from "./_lib/billingEnv.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import { requirePriceIds } from "./_lib/stripePlanMap.js";

const BILLING_ROLES = new Set(["admin", "owner"]);

function jsonFromCaughtError(e: unknown): {
  message: string;
  code?: string;
  hint?: string;
} {
  const base =
    e instanceof Error
      ? { message: e.message }
      : typeof e === "object" &&
          e !== null &&
          "message" in e &&
          typeof (e as { message: unknown }).message === "string"
        ? { message: String((e as { message: string }).message) }
        : { message: String(e) };
  let code: string | undefined;
  if (typeof e === "object" && e !== null && "code" in e && typeof (e as { code: unknown }).code === "string") {
    code = (e as { code: string }).code;
  }
  const m = base.message.toLowerCase();
  const liveKeyTestPrices =
    m.includes("similar object exists in test mode") && m.includes("live mode key");
  const testKeyLivePrices =
    m.includes("similar object exists in live mode") && m.includes("test mode key");

  if (liveKeyTestPrices) {
    return {
      ...base,
      code,
      hint:
        "En Vercel tenés STRIPE_SECRET_KEY en modo LIVE (sk_live_…) pero STRIPE_PRICE_BRONZE_ID / SILVER son precios creados en modo TEST. Solución: en Stripe Dashboard desactivá «Test mode», Productos → cada suscripción → copiá los price_… de producción y pegalos en Vercel. (O, para pruebas, usá sk_test_… y price_* de test en todas.)"
    };
  }
  if (testKeyLivePrices) {
    return {
      ...base,
      code,
      hint:
        "Clave sk_test_* con Price IDs de modo LIVE (o el caso inverso). STRIPE_SECRET_KEY y ambos STRIPE_PRICE_* deben ser siempre del mismo modo: todo test o todo live."
    };
  }

  const priceMismatch =
    m.includes("no such price") ||
    m.includes("similar object exists in") ||
    (m.includes("test mode") && m.includes("live mode")) ||
    code === "resource_missing";
  if (priceMismatch) {
    return {
      ...base,
      code,
      hint:
        "Stripe: la clave secreta (sk_test_* o sk_live_*) y los STRIPE_PRICE_* deben ser del mismo modo y cuenta. Los price_… se copian en Dashboard con el mismo interruptor Test/Live que la clave."
    };
  }
  return { ...base, code };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }

  /** Antes de importar Stripe (evita algunos FALLÓ con módulo en cold start). */
  const missingEnv = billingEnvMissingKeys();
  if (missingEnv.length > 0) {
    res.status(503).json({
      error: "Faltan variables de entorno en Vercel (Production) para el checkout.",
      missing_keys: missingEnv,
      diagnostic_get: "/api/health-billing-env"
    });
    return;
  }

  try {
    const auth = req.headers.authorization;
    const token =
      typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7).trim() : null;
    if (!token) {
      res.status(401).json({ error: "Sin sesión" });
      return;
    }

    let bodyParsed: { companyId?: string; plan?: string };
    try {
      bodyParsed =
        typeof req.body === "string"
          ? (JSON.parse(req.body) as { companyId?: string; plan?: string })
          : (req.body as { companyId?: string; plan?: string });
    } catch {
      res.status(400).json({ error: "body_inválido" });
      return;
    }

    const companyId = bodyParsed.companyId ?? "";
    const plan = bodyParsed.plan === "silver" ? "silver" : "bronze";
    if (!companyId) {
      res.status(400).json({ error: "companyId requerido" });
      return;
    }

    let admin;
    try {
      admin = getSupabaseAdmin();
    } catch (err) {
      const m = err instanceof Error ? err.message : "Supabase admin no configurado";
      res.status(500).json({ error: m });
      return;
    }

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      res.status(401).json({ error: "Sesión inválida" });
      return;
    }

    const { data: member, error: memErr } = await admin
      .from("user_companies")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("company_id", companyId)
      .maybeSingle();

    const role = member && typeof member.role === "string" ? member.role : "";
    if (memErr || !member || !BILLING_ROLES.has(role)) {
      res.status(403).json({ error: "Solo administradores u owners de la empresa pueden contratar planes." });
      return;
    }

    const ids = requirePriceIds();
    const priceId = plan === "silver" ? ids.silver : ids.bronze;
    const secret = process.env.STRIPE_SECRET_KEY!.trim();

    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(secret);

    const appUrl = (() => {
      const site = (process.env.SITE_URL ?? process.env.VITE_SITE_URL)?.trim();
      if (site) return site.replace(/\/$/, "");
      if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
      return "http://localhost:5173";
    })();

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/billing?checkout=success`,
      cancel_url: `${appUrl}/billing?checkout=cancel`,
      customer_email: userData.user.email ?? undefined,
      client_reference_id: companyId,
      subscription_data: {
        metadata: { company_id: companyId, plan_type: plan }
      },
      metadata: { company_id: companyId, plan_type: plan }
    });

    res.status(200).json({ url: session.url });
  } catch (e) {
    console.error("[create-checkout-session]", e);
    const { message, code, hint } = jsonFromCaughtError(e);
    res.status(500).json({
      error: message,
      code: code ?? null,
      ...(hint ? { hint } : {})
    });
  }
}
