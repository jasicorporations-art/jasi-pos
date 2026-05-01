create table if not exists public.daily_ledger (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  total_sales numeric(14,2) not null default 0,
  total_costs numeric(14,2) not null default 0,
  tax_collected numeric(14,2) not null default 0,
  net_profit numeric(14,2) not null default 0,
  store_id uuid not null references public.branches(id),
  company_id uuid not null references public.companies(id),
  created_at timestamptz not null default now(),
  unique (date, store_id, company_id)
);

create table if not exists public.product_costs_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  company_id uuid not null references public.companies(id),
  store_id uuid not null references public.branches(id),
  supplier_name text,
  unit_cost numeric(14,4) not null,
  quantity_in numeric(14,3) not null,
  remaining_quantity numeric(14,3) not null,
  effective_date date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  store_id uuid references public.branches(id),
  description text not null,
  amount numeric(14,2) not null,
  category text not null check (category in ('renta', 'luz', 'nomina', 'otros')),
  date date not null default current_date,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.tax_config (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  name text not null,
  rate_percent numeric(8,4) not null,
  is_inclusive boolean not null default false,
  is_active boolean not null default true,
  valid_from date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_losses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  store_id uuid not null references public.branches(id),
  product_id uuid not null references public.products(id),
  quantity numeric(14,3) not null,
  unit_cost numeric(14,4) not null,
  reason text not null default 'merma',
  notes text,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.cash_reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  store_id uuid not null references public.branches(id),
  cash_register_id uuid not null references public.cash_registers(id),
  report_type text not null check (report_type in ('x_report', 'z_report')),
  expected_cash numeric(14,2) not null default 0,
  expected_card numeric(14,2) not null default 0,
  declared_cash numeric(14,2),
  variance numeric(14,2),
  total_sales numeric(14,2) not null default 0,
  generated_by uuid references public.users(id),
  generated_at timestamptz not null default now()
);

create or replace function public.get_active_tax_rate(p_company_id uuid, p_date date)
returns numeric
language sql
stable
as $$
  select coalesce(sum(rate_percent), 0)
  from public.tax_config
  where company_id = p_company_id
    and is_active = true
    and valid_from <= p_date;
$$;

create or replace function public.consume_fifo_cost(
  p_product_id uuid,
  p_company_id uuid,
  p_store_id uuid,
  p_qty numeric
)
returns numeric
language plpgsql
as $$
declare
  v_remaining numeric := p_qty;
  v_cost numeric := 0;
  lot record;
  v_take numeric;
begin
  for lot in
    select id, unit_cost, remaining_quantity
    from public.product_costs_history
    where product_id = p_product_id
      and company_id = p_company_id
      and store_id = p_store_id
      and remaining_quantity > 0
    order by effective_date asc, created_at asc
  loop
    exit when v_remaining <= 0;
    v_take := least(v_remaining, lot.remaining_quantity);
    v_cost := v_cost + (v_take * lot.unit_cost);
    update public.product_costs_history
    set remaining_quantity = remaining_quantity - v_take
    where id = lot.id;
    v_remaining := v_remaining - v_take;
  end loop;

  if v_remaining > 0 then
    -- fallback to current product cost if FIFO lots are insufficient
    select v_cost + (v_remaining * coalesce(cost_price, 0))
      into v_cost
    from public.products
    where id = p_product_id;
  end if;

  return coalesce(v_cost, 0);
end;
$$;

create or replace function public.ensure_daily_ledger_row(
  p_company_id uuid,
  p_store_id uuid,
  p_date date
)
returns uuid
language plpgsql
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

create or replace function public.handle_sale_item_accounting()
returns trigger
language plpgsql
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

drop trigger if exists trg_sale_item_accounting on public.sale_items;
create trigger trg_sale_item_accounting
after insert on public.sale_items
for each row
execute function public.handle_sale_item_accounting();

create or replace function public.handle_expense_accounting()
returns trigger
language plpgsql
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

drop trigger if exists trg_expense_accounting on public.expenses;
create trigger trg_expense_accounting
after insert on public.expenses
for each row
execute function public.handle_expense_accounting();

create or replace function public.register_inventory_loss(
  p_company_id uuid,
  p_store_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_reason text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_unit_cost numeric;
  v_id uuid;
begin
  select coalesce(cost_price, 0) into v_unit_cost from public.products where id = p_product_id;

  insert into public.inventory_losses(company_id, store_id, product_id, quantity, unit_cost, reason, notes, created_by)
  values (p_company_id, p_store_id, p_product_id, p_quantity, v_unit_cost, coalesce(p_reason, 'merma'), p_notes, auth.uid())
  returning id into v_id;

  update public.products
  set stock = greatest(0, stock - p_quantity),
      updated_at = now()
  where id = p_product_id;

  insert into public.inventory_movements(product_id, movement_type, quantity, reason, created_by, company_id, branch_id)
  values (p_product_id, 'out', p_quantity, 'merma', auth.uid(), p_company_id, p_store_id);

  perform public.ensure_daily_ledger_row(p_company_id, p_store_id, current_date);
  update public.daily_ledger
  set total_costs = total_costs + (p_quantity * v_unit_cost),
      net_profit = total_sales - (total_costs + (p_quantity * v_unit_cost)) - tax_collected
  where date = current_date
    and store_id = p_store_id
    and company_id = p_company_id;

  return v_id;
end;
$$;

create or replace function public.generate_cash_report(
  p_cash_register_id uuid,
  p_report_type text,
  p_declared_cash numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_register record;
  v_expected_cash numeric;
  v_expected_card numeric;
  v_total_sales numeric;
  v_variance numeric;
  v_id uuid;
begin
  select * into v_register from public.cash_registers where id = p_cash_register_id;

  select coalesce(sum(total), 0) into v_total_sales
  from public.sales
  where cash_register_id = p_cash_register_id;

  select coalesce(sum(total), 0) into v_expected_cash
  from public.sales
  where cash_register_id = p_cash_register_id
    and payment_method = 'cash';

  select coalesce(sum(total), 0) into v_expected_card
  from public.sales
  where cash_register_id = p_cash_register_id
    and payment_method in ('card', 'mixed');

  v_variance := case
    when p_declared_cash is null then null
    else p_declared_cash - v_expected_cash
  end;

  insert into public.cash_reports(
    company_id, store_id, cash_register_id, report_type,
    expected_cash, expected_card, declared_cash, variance, total_sales, generated_by
  )
  values (
    v_register.company_id, v_register.branch_id, p_cash_register_id, p_report_type,
    v_expected_cash, v_expected_card, p_declared_cash, v_variance, v_total_sales, auth.uid()
  )
  returning id into v_id;

  if p_report_type = 'z_report' then
    update public.cash_registers
    set status = 'closed',
        closed_at = now(),
        closed_by = auth.uid(),
        closing_amount = coalesce(p_declared_cash, v_expected_cash)
    where id = p_cash_register_id;
  end if;

  return v_id;
end;
$$;

create or replace view public.inventory_valuation_view as
select
  p.company_id,
  im.branch_id as store_id,
  p.id as product_id,
  p.name as product_name,
  p.stock as stock_qty,
  p.cost_price as avg_cost,
  (p.stock * p.cost_price)::numeric(14,2) as inventory_value
from public.products p
left join lateral (
  select branch_id
  from public.inventory_movements mv
  where mv.product_id = p.id
  order by mv.created_at desc
  limit 1
) im on true;

create or replace function public.detect_margin_alerts(p_company_id uuid, p_store_id uuid)
returns table (
  product_id uuid,
  product_name text,
  sale_price numeric,
  cost_price numeric,
  margin_percent numeric,
  severity text
)
language sql
stable
as $$
  select
    p.id,
    p.name,
    p.sale_price,
    p.cost_price,
    case
      when p.sale_price = 0 then 0
      else ((p.sale_price - p.cost_price) / p.sale_price) * 100
    end as margin_percent,
    case
      when p.sale_price <= p.cost_price then 'critical'
      when p.sale_price <= (p.cost_price * 1.05) then 'warning'
      else 'warning'
    end as severity
  from public.products p
  where p.company_id = p_company_id
    and exists (
      select 1
      from public.inventory_movements mv
      where mv.product_id = p.id
        and mv.branch_id = p_store_id
      limit 1
    )
    and p.sale_price <= (p.cost_price * 1.05);
$$;

create or replace view public.margin_by_product_view as
select
  p.company_id,
  s.branch_id as store_id,
  si.product_id,
  p.name as product_name,
  sum(si.quantity) as qty_sold,
  sum((si.unit_price - si.discount) * si.quantity) as revenue,
  sum((p.cost_price) * si.quantity) as cost,
  sum((si.unit_price - si.discount) * si.quantity) - sum((p.cost_price) * si.quantity) as gross_margin
from public.sale_items si
join public.sales s on s.id = si.sale_id
join public.products p on p.id = si.product_id
group by p.company_id, s.branch_id, si.product_id, p.name;

create or replace view public.margin_by_category_view as
select
  p.company_id,
  s.branch_id as store_id,
  c.id as category_id,
  c.name as category_name,
  sum((si.unit_price - si.discount) * si.quantity) as revenue,
  sum((p.cost_price) * si.quantity) as cost,
  sum((si.unit_price - si.discount) * si.quantity) - sum((p.cost_price) * si.quantity) as gross_margin
from public.sale_items si
join public.sales s on s.id = si.sale_id
join public.products p on p.id = si.product_id
left join public.categories c on c.id = p.category_id
group by p.company_id, s.branch_id, c.id, c.name;

alter table public.daily_ledger enable row level security;
alter table public.product_costs_history enable row level security;
alter table public.expenses enable row level security;
alter table public.tax_config enable row level security;
alter table public.inventory_losses enable row level security;
alter table public.cash_reports enable row level security;

create policy "daily ledger by branch scope" on public.daily_ledger
for all
using (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
);

create policy "product cost history by branch scope" on public.product_costs_history
for all
using (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
);

create policy "expenses by branch scope" on public.expenses
for all
using (
  company_id in (select public.current_company_ids())
  and (store_id is null or store_id in (select public.current_branch_ids()))
)
with check (
  company_id in (select public.current_company_ids())
  and (store_id is null or store_id in (select public.current_branch_ids()))
);

create policy "tax config by company scope" on public.tax_config
for all
using (company_id in (select public.current_company_ids()))
with check (company_id in (select public.current_company_ids()));

create policy "inventory losses by branch scope" on public.inventory_losses
for all
using (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
);

create policy "cash reports by branch scope" on public.cash_reports
for all
using (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
);
