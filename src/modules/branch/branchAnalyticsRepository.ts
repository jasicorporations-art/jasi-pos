import { supabase } from "@/lib/supabase";

export type BranchSalesSummaryRow = {
  branch_id: string;
  branch_name: string;
  branch_code: string;
  gross_total: number;
  sale_count: number;
};

export const branchAnalyticsRepository = {
  async summarizeBranchSales(params: {
    companyId: string;
    from: Date;
    to: Date;
  }): Promise<BranchSalesSummaryRow[]> {
    const { data, error } = await supabase.rpc("branch_sales_summary", {
      p_company_id: params.companyId,
      p_from: params.from.toISOString(),
      p_to: params.to.toISOString()
    });

    if (error) throw error;

    const rows = (Array.isArray(data) ? data : []) as Array<{
      branch_id: string;
      branch_name: string;
      branch_code: string;
      gross_total: string | number;
      sale_count: string | number | bigint;
    }>;

    return rows.map((r) => ({
      branch_id: r.branch_id,
      branch_name: r.branch_name,
      branch_code: r.branch_code,
      gross_total: Number(r.gross_total),
      sale_count: Number(r.sale_count)
    }));
  }
};
