export type PlanType = "starter" | "bronze" | "silver";

export const PLAN_ORDER: PlanType[] = ["starter", "bronze", "silver"];

export const PLAN_LABELS: Record<PlanType, string> = {
  starter: "Starter (gratis)",
  bronze: "Bronce",
  silver: "Plata"
};

export const PLAN_PRICING_USD: Record<PlanType, number | null> = {
  starter: 0,
  bronze: 25,
  silver: 59
};

/** Límites null = ilimitado */
export const PLAN_LIMITS_DESC: Record<
  PlanType,
  { products: string; customers: string; branches: string; features: string[] }
> = {
  starter: {
    products: "Hasta 10 productos",
    customers: "Hasta 5 clientes",
    branches: "1 sucursal",
    features: ["POS básico", "Reportes del día (Cobrado hoy: solo hoy)", "Sin facturación fiscal en POS"]
  },
  bronze: {
    products: "Productos ilimitados",
    customers: "Hasta 50 clientes",
    branches: "Hasta 5 sucursales",
    features: ["Facturación fiscal en POS", "Reportes amplios", "Soporte por email (según operación)"]
  },
  silver: {
    products: "Ilimitado",
    customers: "Ilimitado",
    branches: "Multi-sucursal ilimitada",
    features: ["Todo lo anterior", "Escala completa", "Prioridad operativa"]
  }
};

export function planFromPriceId(
  priceId: string,
  map: { bronze: string; silver: string }
): PlanType | null {
  if (priceId === map.bronze) return "bronze";
  if (priceId === map.silver) return "silver";
  return null;
}
