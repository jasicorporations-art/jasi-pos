import type { VercelRequest, VercelResponse } from "@vercel/node";
import Stripe from "stripe";
import getRawBody from "raw-body";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import { planForPrice } from "./_lib/stripePlanMap.js";

async function applySubscriptionToCompany(
  admin: ReturnType<typeof getSupabaseAdmin>,
  companyId: string,
  payload: {
    plan: "starter" | "bronze" | "silver";
    customerId: string | null;
    subscriptionId: string | null;
    priceId: string | null;
    status: string;
  }
): Promise<void> {
  const { error } = await admin
    .from("companies")
    .update({
      plan_type: payload.plan,
      stripe_customer_id: payload.customerId,
      stripe_subscription_id: payload.subscriptionId,
      stripe_price_id: payload.priceId,
      subscription_status: payload.status
    })
    .eq("id", companyId);

  if (error) {
    console.error("supabase companies update", error.message);
    throw error;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).send("Method not allowed");
    return;
  }

  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret =
    process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? process.env.STRIPE_WEBHOOKS_SECRET?.trim();
  if (!secret || !webhookSecret) {
    res.status(500).json({ error: "stripe_env_missing" });
    return;
  }

  let raw: Buffer;
  try {
    const cl = req.headers["content-length"];
    const length = typeof cl === "string" ? Number(cl) : undefined;
    raw = await getRawBody(req, { limit: "2mb", length: Number.isFinite(length ?? NaN) ? length : undefined });
  } catch {
    res.status(400).send("empty body");
    return;
  }

  const stripe = new Stripe(secret);
  const sig = req.headers["stripe-signature"];
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig as string, webhookSecret);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "firma_inválida";
    res.status(400).send(`Webhook error: ${msg}`);
    return;
  }

  const admin = getSupabaseAdmin();

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription" || typeof session.subscription !== "string") {
        res.json({ received: true });
        return;
      }
      const sub = await stripe.subscriptions.retrieve(session.subscription);
      let companyId =
        typeof session.metadata?.company_id === "string"
          ? session.metadata.company_id
          : typeof session.client_reference_id === "string"
            ? session.client_reference_id
            : null;
      if (!companyId) {
        const { data } = await admin
          .from("companies")
          .select("id")
          .eq("stripe_subscription_id", session.subscription)
          .maybeSingle();
        companyId = data?.id ?? null;
      }
      if (!companyId) {
        res.json({ received: true });
        return;
      }
      const priceId = sub.items.data[0]?.price?.id ?? null;
      const tier = priceId ? planForPrice(priceId) : null;
      if (!tier) {
        res.json({ received: true });
        return;
      }
      await applySubscriptionToCompany(admin, companyId, {
        plan: tier,
        customerId: typeof session.customer === "string" ? session.customer : null,
        subscriptionId: sub.id,
        priceId,
        status: sub.status
      });
    }

    if (event.type === "customer.subscription.updated") {
      const sub = event.data.object as Stripe.Subscription;
      let companyId = typeof sub.metadata?.company_id === "string" ? sub.metadata.company_id : null;
      if (!companyId) {
        const { data } = await admin.from("companies").select("id").eq("stripe_subscription_id", sub.id).maybeSingle();
        companyId = data?.id ?? null;
      }
      if (!companyId) {
        res.json({ received: true });
        return;
      }
      const priceId = sub.items.data[0]?.price?.id ?? null;
      const tier = priceId ? planForPrice(priceId) : null;
      if (!tier) {
        res.json({ received: true });
        return;
      }
      await applySubscriptionToCompany(admin, companyId, {
        plan: tier,
        customerId: typeof sub.customer === "string" ? sub.customer : null,
        subscriptionId: sub.id,
        priceId,
        status: sub.status
      });
    }

    if (event.type === "customer.subscription.deleted") {
      const sub = event.data.object as Stripe.Subscription;
      let companyId = typeof sub.metadata?.company_id === "string" ? sub.metadata.company_id : null;
      if (!companyId) {
        const { data } = await admin.from("companies").select("id").eq("stripe_subscription_id", sub.id).maybeSingle();
        companyId = data?.id ?? null;
      }
      if (!companyId) {
        res.json({ received: true });
        return;
      }
      await applySubscriptionToCompany(admin, companyId, {
        plan: "starter",
        customerId: typeof sub.customer === "string" ? sub.customer : null,
        subscriptionId: null,
        priceId: null,
        status: "canceled"
      });
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "handler_failed" });
    return;
  }

  res.json({ received: true });
}
