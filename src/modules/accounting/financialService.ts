import Decimal from "decimal.js";
import { supabase } from "@/lib/supabase";
import {
  ExpenseRow,
  InventoryValuationRow,
  LedgerRow,
  MarginAlert,
  ProfitLossSummary,
  TaxConfigRow
} from "@/modules/accounting/types";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

function d(value: string | number | null | undefined) {
  return new Decimal(value ?? 0);
}

export function formatMoney(value: Decimal) {
  return value.toFixed(2);
}

export const financialService = {
  async getTaxConfig(companyId: string): Promise<TaxConfigRow[]> {
    const { data, error } = await supabase
      .from("tax_config")
      .select("id,company_id,name,rate_percent,is_inclusive,is_active,valid_from")
      .eq("company_id", companyId)
      .eq("is_active", true)
      .order("valid_from", { ascending: false });
    if (error || !data) return [];
    return data as TaxConfigRow[];
  },

  async getLedgerRange(companyId: string, storeId: string, from: string, to: string): Promise<LedgerRow[]> {
    const { data, error } = await supabase
      .from("daily_ledger")
      .select("id,date,total_sales,total_costs,tax_collected,net_profit,store_id,company_id")
      .eq("company_id", companyId)
      .eq("store_id", storeId)
      .gte("date", from)
      .lte("date", to)
      .order("date", { ascending: true });
    if (error || !data) return [];
    return data as LedgerRow[];
  },

  async getExpensesRange(companyId: string, storeId: string, from: string, to: string): Promise<ExpenseRow[]> {
    const { data, error } = await supabase
      .from("expenses")
      .select("id,company_id,store_id,description,amount,category,date,created_by")
      .eq("company_id", companyId)
      .or(`store_id.eq.${storeId},store_id.is.null`)
      .gte("date", from)
      .lte("date", to);
    if (error || !data) return [];
    return data as ExpenseRow[];
  },

  summarizeProfitLoss(ledger: LedgerRow[], expenses: ExpenseRow[]): ProfitLossSummary {
    const netSales = ledger.reduce((acc, row) => acc.plus(d(row.total_sales)), new Decimal(0));
    const cogs = ledger.reduce((acc, row) => acc.plus(d(row.total_costs)), new Decimal(0));
    const taxCollected = ledger.reduce((acc, row) => acc.plus(d(row.tax_collected)), new Decimal(0));
    const grossProfit = netSales.minus(cogs);
    const operatingExpenses = expenses.reduce((acc, item) => acc.plus(d(item.amount)), new Decimal(0));
    const netProfit = grossProfit.minus(operatingExpenses);
    const averageMarginPercent = netSales.eq(0) ? new Decimal(0) : grossProfit.div(netSales).times(100);

    return {
      netSales: formatMoney(netSales),
      cogs: formatMoney(cogs),
      grossProfit: formatMoney(grossProfit),
      expenses: formatMoney(operatingExpenses),
      taxCollected: formatMoney(taxCollected),
      netProfit: formatMoney(netProfit),
      averageMarginPercent: averageMarginPercent.toFixed(2)
    };
  },

  async getInventoryValuation(companyId: string, storeId: string): Promise<InventoryValuationRow[]> {
    const { data, error } = await supabase
      .from("inventory_valuation_view")
      .select("product_id,product_name,stock_qty,avg_cost,inventory_value")
      .eq("company_id", companyId)
      .eq("store_id", storeId)
      .order("inventory_value", { ascending: false });
    if (error || !data) return [];
    return data as InventoryValuationRow[];
  },

  async getMarginAlerts(companyId: string, storeId: string): Promise<MarginAlert[]> {
    const { data, error } = await supabase.rpc("detect_margin_alerts", {
      p_company_id: companyId,
      p_store_id: storeId
    });
    if (error || !data) return [];
    return (data as MarginAlert[]).map((row) => ({
      ...row,
      severity: row.severity ?? "warning"
    }));
  },

  exportLedgerCsv(rows: LedgerRow[]) {
    const header = "date,total_sales,total_costs,tax_collected,net_profit,store_id\n";
    const lines = rows.map((row) =>
      [row.date, row.total_sales, row.total_costs, row.tax_collected, row.net_profit, row.store_id].join(",")
    );
    const csv = `${header}${lines.join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `daily-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
};
