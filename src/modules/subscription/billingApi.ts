import { supabase } from "@/lib/supabase";

export async function startStripeCheckoutSession(companyId: string, plan: "bronze" | "silver"): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    throw new Error("Sesión expirada. Iniciá sesión de nuevo.");
  }

  const res = await fetch("/api/create-checkout-session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ companyId, plan })
  });

  const raw = await res.text();
  const ct = res.headers.get("content-type") ?? "";
  let body: { error?: string; url?: string; hint?: string; code?: string | null };

  try {
    body = JSON.parse(raw) as { error?: string; url?: string; hint?: string; code?: string | null };
  } catch {
    const preview = raw.replace(/\s+/g, " ").trim().slice(0, 220);
    /** Muy habitual: HTML de error de Vercel («An/A server error…») ⇒ el primer token al parsear es la letra A. */
    throw new Error(
      [
        `El servidor respondió ${res.status} con cuerpo que no es JSON (suele ser HTML de error). Ahí aparece «Unexpected token 'A'»: el contenido empieza con texto («An error…», «A server…»).`,
        `Content-Type: ${ct || "—"} · muestra del cuerpo: "${preview}${raw.length > 220 ? "…" : ""}"`,
        "",
        "Revisá en Vercel → Deployments → [último] → Logs, filtro por create-checkout-session. En Production verificá: STRIPE_SECRET_KEY, STRIPE_PRICE_BRONZE_ID, STRIPE_PRICE_SILVER_ID, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL."
      ].join("\n")
    );
  }

  if (!res.ok || !body.url) {
    const parts = [body.error, body.hint, body.code ? ` (${body.code})` : ""].filter(Boolean);
    throw new Error(parts.join("\n") || "No se pudo iniciar el pago.");
  }

  window.location.href = body.url;
}
