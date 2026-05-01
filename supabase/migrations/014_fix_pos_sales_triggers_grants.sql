-- Fix POS checkout: triggers must bypass accounting/inventory/product RLS; ensure table privileges.

-- -----------------------------------------------------------------------------
-- Accounting & inventory triggers: run as SECURITY DEFINER so RLS does not roll
-- back sales/sale_items when updating daily_ledger or product stock from triggers.
-- -----------------------------------------------------------------------------

create or replace function public.ensure_daily_ledger_row(
  p_company_id uuid,
  p_store_id uuid,
  p_date date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.daily_ledger(date, store_id, company_id)
  values (p_date, p_store_id, p_company_id)
  on conflict (date, store_id, company_id) do nothing;

  select id into v_id
  from public.daily_ledger
  where date = p_date
    and store_id = p_store_id
    and company_id = p_company_id;

  return v_id;
end;
$$;

create or replace function public.handle_sale_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale record;
begin
  update public.products
  set stock = stock - new.quantity,
      updated_at = now()
  where id = new.product_id;

  select company_id, branch_id into v_sale from public.sales where id = new.sale_id;

  insert into public.inventory_movements(
    product_id,
    movement_type,
    quantity,
    reason,
    sale_id,
    company_id,
    branch_id,
    created_by
  )
  values (
    new.product_id,
    'out',
    new.quantity,
    'sale',
    new.sale_id,
    v_sale.company_id,
    v_sale.branch_id,
    auth.uid()
  );

  return new;
end;
$$;

create or replace function public.handle_sale_item_accounting()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale record;
  v_sale_date date;
  v_tax_rate numeric;
  v_line_subtotal numeric;
  v_tax_amount numeric;
  v_cost numeric;
begin
  select id, company_id, branch_id, created_at
  into v_sale
  from public.sales
  where id = new.sale_id;

  v_sale_date := (v_sale.created_at at time zone 'UTC')::date;
  v_tax_rate := public.get_active_tax_rate(v_sale.company_id, v_sale_date) / 100.0;
  v_line_subtotal := (new.unit_price - new.discount) * new.quantity;
  v_tax_amount := v_line_subtotal * v_tax_rate;
  v_cost := public.consume_fifo_cost(new.product_id, v_sale.company_id, v_sale.branch_id, new.quantity);

  perform public.ensure_daily_ledger_row(v_sale.company_id, v_sale.branch_id, v_sale_date);

  update public.daily_ledger
  set total_sales = total_sales + v_line_subtotal,
      total_costs = total_costs + v_cost,
      tax_collected = tax_collected + v_tax_amount,
      net_profit = (total_sales + v_line_subtotal) - (total_costs + v_cost) - (tax_collected + v_tax_amount)
  where date = v_sale_date
    and store_id = v_sale.branch_id
    and company_id = v_sale.company_id;

  return new;
end;
$$;

create or replace function public.handle_sales_payment_ledger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale_date date;
begin
  v_sale_date := (new.created_at at time zone 'UTC')::date;

  perform public.ensure_daily_ledger_row(new.company_id, new.branch_id, v_sale_date);

  update public.daily_ledger
  set cash_sales = cash_sales + coalesce(new.cash_amount, 0),
      card_sales = card_sales + coalesce(new.card_amount, 0)
  where date = v_sale_date
    and store_id = new.branch_id
    and company_id = new.company_id;

  return new;
end;
$$;

create or replace function public.handle_expense_accounting()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.store_id is null then
    return new;
  end if;

  perform public.ensure_daily_ledger_row(new.company_id, new.store_id, new.date);
  update public.daily_ledger
  set total_costs = total_costs + new.amount,
      net_profit = total_sales - (total_costs + new.amount) - tax_collected
  where date = new.date
    and store_id = new.store_id
    and company_id = new.company_id;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
--Privileges: anon key + JWT must be able to write core POS tables when RLS passes.
-- -----------------------------------------------------------------------------

grant usage on schema public to authenticated;

grant select, insert, update on table public.categories to authenticated;
grant select, insert, update on table public.sales to authenticated;
grant select, insert, update on table public.sale_items to authenticated;

grant usage, select on all sequences in schema public to authenticated;
