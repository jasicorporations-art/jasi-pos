export type Branch = {
  id: string;
  company_id: string;
  name: string;
  code: string;
  business_type: "general" | "supermercado" | "ferreteria" | "repuestos" | "ropa";
};

export type BranchMembership = {
  branch_id: string;
  company_id: string;
  role: "manager" | "supervisor" | "cashier";
  branch: Branch;
};
