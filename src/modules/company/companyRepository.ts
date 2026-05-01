import { supabase } from "@/lib/supabase";
import { CompanyMembership } from "@/modules/company/types";

export const companyRepository = {
  async listMemberships(): Promise<CompanyMembership[]> {
    const { data, error } = await supabase
      .from("user_companies")
      .select(
        "company_id,role,company:companies(id,name,slug,plan_type,subscription_status,phone,rnc,address,business_type,currency_code)"
      )
      .order("created_at", { ascending: true });

    if (error || !data) return [];
    return data as unknown as CompanyMembership[];
  },

  async updateCompanyProfile(input: {
    companyId: string;
    name: string;
    phone: string;
    rnc: string;
    address: string;
    businessType: string;
    currencyCode: string;
  }): Promise<void> {
    const { error } = await supabase.rpc("update_company_profile", {
      p_company_id: input.companyId,
      p_name: input.name,
      p_phone: input.phone,
      p_rnc: input.rnc,
      p_address: input.address,
      p_business_type: input.businessType,
      p_currency_code: input.currencyCode
    });
    if (error) throw error;
  }
};
