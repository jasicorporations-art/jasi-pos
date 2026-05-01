import type { PlanType } from "@/modules/subscription/planConfig";

export type { PlanType };

export type BusinessTypeSlug = "general" | "supermercado" | "ferreteria" | "repuestos" | "ropa";

export type Company = {
  id: string;
  name: string;
  slug: string;
  plan_type: PlanType;
  subscription_status: string | null;
  phone?: string | null;
  rnc?: string | null;
  address?: string | null;
  business_type?: BusinessTypeSlug | string | null;
  currency_code?: string | null;
};

export type CompanyMembership = {
  company_id: string;
  role: "owner" | "admin" | "supervisor" | "cashier";
  company: Company;
};
