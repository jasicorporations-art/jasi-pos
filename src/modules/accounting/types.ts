export type MoneyInput = string | number;

export type LedgerRow = {
  id: string;
  date: string;
  total_sales: string;
  total_costs: string;
  tax_collected: string;
  net_profit: string;
  store_id: string;
  company_id: string;
};

export type ProductCostHistoryRow = {
  id: string;
  product_id: string;
  company_id: string;
  store_id: string;
  supplier_name: string | null;
  unit_cost: string;
  quantity_in: string;
  remaining_quantity: string;
  effective_date: string;
  created_at: string;
};

export type ExpenseRow = {
  id: string;
  company_id: string;
  store_id: string | null;
  description: string;
  amount: string;
  category: "renta" | "luz" | "nomina" | "otros";
  date: string;
  created_by: string | null;
};

export type TaxConfigRow = {
  id: string;
  company_id: string;
  name: string;
  rate_percent: string;
  is_inclusive: boolean;
  is_active: boolean;
  valid_from: string;
};

export type ProfitLossSummary = {
  netSales: string;
  cogs: string;
  grossProfit: string;
  expenses: string;
  taxCollected: string;
  netProfit: string;
  averageMarginPercent: string;
};

export type CashReportRow = {
  id: string;
  report_type: "x_report" | "z_report";
  cash_register_id: string;
  expected_cash: string;
  expected_card: string;
  declared_cash: string | null;
  variance: string | null;
  total_sales: string;
  generated_at: string;
};

export type InventoryValuationRow = {
  product_id: string;
  product_name: string;
  stock_qty: string;
  avg_cost: string;
  inventory_value: string;
};

export type MarginAlert = {
  productId: string;
  productName: string;
  salePrice: string;
  costPrice: string;
  marginPercent: string;
  severity: "critical" | "warning";
};
