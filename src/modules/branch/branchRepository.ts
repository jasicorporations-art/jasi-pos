import { supabase } from "@/lib/supabase";
import { BranchMembership } from "@/modules/branch/types";

export type CreateBranchInput = {
  name: string;
  code: string;
  businessType: string;
};

export const branchRepository = {
  async listMemberships(companyId: string): Promise<BranchMembership[]> {
    const { data, error } = await supabase
      .from("user_branches")
      .select("branch_id,company_id,role,branch:branches(id,company_id,name,code,business_type)")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });

    if (error || !data) return [];
    return data as unknown as BranchMembership[];
  },

  /** Requiere migración SQL `015_create_branch_rpc.sql` y rol admin en la empresa. */
  async createBranch(companyId: string, input: CreateBranchInput): Promise<string> {
    const { data, error } = await supabase.rpc("create_branch_for_company", {
      p_company_id: companyId,
      p_name: input.name.trim(),
      p_code: input.code.trim(),
      p_business_type: input.businessType.trim()
    });
    if (error) throw error;
    const id = data as string | null;
    if (!id) throw new Error("Respuesta sin id de sucursal");
    return id;
  }
};
