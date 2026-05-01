export function requirePriceIds(): { bronze: string; silver: string } {
  const bronze = process.env.STRIPE_PRICE_BRONZE_ID;
  const silver = process.env.STRIPE_PRICE_SILVER_ID;
  if (!bronze || !silver) {
    throw new Error("Definí STRIPE_PRICE_BRONZE_ID y STRIPE_PRICE_SILVER_ID");
  }
  return { bronze, silver };
}

export function tryPriceIds(): { bronze: string; silver: string } | null {
  const bronze = process.env.STRIPE_PRICE_BRONZE_ID;
  const silver = process.env.STRIPE_PRICE_SILVER_ID;
  if (!bronze || !silver) return null;
  return { bronze, silver };
}

export function planForPrice(priceId: string): "bronze" | "silver" | null {
  const ids = tryPriceIds();
  if (!ids) return null;
  if (priceId === ids.bronze) return "bronze";
  if (priceId === ids.silver) return "silver";
  return null;
}
