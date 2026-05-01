-- Plan Ancla + límites por empresa (mapeamos "tienda" a public.companies)
-- starter | bronze | silver

alter table public.companies
  add column if not exists plan_type text not null default 'starter'
    check (plan_type in ('starter', 'bronze', 'silver')),
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text unique,
  add column if not exists stripe_price_id text,
  add column if not exists subscription_status text not null default 'active';

comment on column public.companies.plan_type is 'starter=gratis, bronze=crecimiento, silver=pro multi-sucursal';
comment on column public.companies.subscription_status is 'active, trialing, past_due, canceled, incomplete — starter siempre active';

-- Normaliza estados cancelados a plan starter (webhook puede setear antes de borrar sub)
create or replace function public.plan_product_limit(p_plan text)
returns int
language sql
immutable
as $$
  select case p_plan when 'starter' then 10 when 'bronze' then null else null end::int;
$$;

create or replace function public.plan_customer_limit(p_plan text)
returns int
language sql
immutable
as $$
  select case p_plan when 'starter' then 5 when 'bronze' then 50 else null end::int;
$$;

create or replace function public.plan_branch_limit(p_plan text)
returns int
language sql
immutable
as $$
  select case p_plan when 'starter' then 1 when 'bronze' then 5 else null end::int;
$$;

create or replace function public.enforce_company_plan_products()
returns trigger
language plpgsql
as $$
declare
  v_plan text;
  v_limit int;
  v_cnt int;
begin
  select c.plan_type into v_plan from public.companies c where c.id = new.company_id;
  if v_plan is null then
    return new;
  end if;
  v_limit := public.plan_product_limit(v_plan);
  if v_limit is null then
    return new;
  end if;
  select count(*)::int into v_cnt from public.products p where p.company_id = new.company_id;
  if v_cnt >= v_limit then
    raise exception 'PLAN_LIMIT_PRODUCTS'
      using hint = format('Tu plan %s permite hasta %s productos.', v_plan, v_limit);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_plan_products on public.products;
create trigger trg_enforce_plan_products
before insert on public.products
for each row
execute function public.enforce_company_plan_products();

create or replace function public.enforce_company_plan_customers()
returns trigger
language plpgsql
as $$
declare
  v_plan text;
  v_limit int;
  v_cnt int;
begin
  select c.plan_type into v_plan from public.companies c where c.id = new.company_id;
  if v_plan is null then
    return new;
  end if;
  v_limit := public.plan_customer_limit(v_plan);
  if v_limit is null then
    return new;
  end if;
  select count(*)::int into v_cnt from public.customers cu where cu.company_id = new.company_id;
  if v_cnt >= v_limit then
    raise exception 'PLAN_LIMIT_CUSTOMERS'
      using hint = format('Tu plan %s permite hasta %s clientes.', v_plan, v_limit);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_plan_customers on public.customers;
create trigger trg_enforce_plan_customers
before insert on public.customers
for each row
execute function public.enforce_company_plan_customers();

create or replace function public.enforce_company_plan_branches()
returns trigger
language plpgsql
as $$
declare
  v_plan text;
  v_limit int;
  v_cnt int;
begin
  select c.plan_type into v_plan from public.companies c where c.id = new.company_id;
  if v_plan is null then
    return new;
  end if;
  v_limit := public.plan_branch_limit(v_plan);
  if v_limit is null then
    return new;
  end if;
  select count(*)::int into v_cnt from public.branches b where b.company_id = new.company_id;
  if v_cnt >= v_limit then
    raise exception 'PLAN_LIMIT_BRANCHES'
      using hint = format('Tu plan %s alcanzó el máximo de sucursales (%s).', v_plan, v_limit);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_plan_branches on public.branches;
create trigger trg_enforce_plan_branches
before insert on public.branches
for each row
execute function public.enforce_company_plan_branches();

-- RPC para el cliente: pre-validar y mostrar UI (misma lógica que triggers)
create or replace function public.check_company_plan_limits(p_company_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_pc int;
  v_cc int;
  v_bc int;
  v_pl int;
  v_cl int;
  v_bl int;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if not exists (
    select 1 from public.user_companies uc
    where uc.user_id = auth.uid() and uc.company_id = p_company_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  select c.plan_type into v_plan from public.companies c where c.id = p_company_id;
  if v_plan is null then
    v_plan := 'starter';
  end if;

  select count(*)::int into v_pc from public.products p where p.company_id = p_company_id;
  select count(*)::int into v_cc from public.customers cu where cu.company_id = p_company_id;
  select count(*)::int into v_bc from public.branches b where b.company_id = p_company_id;

  v_pl := public.plan_product_limit(v_plan);
  v_cl := public.plan_customer_limit(v_plan);
  v_bl := public.plan_branch_limit(v_plan);

  return jsonb_build_object(
    'ok', true,
    'plan_type', v_plan,
    'counts', jsonb_build_object('products', v_pc, 'customers', v_cc, 'branches', v_bc),
    'limits', jsonb_build_object(
      'products', to_jsonb(v_pl),
      'customers', to_jsonb(v_cl),
      'branches', to_jsonb(v_bl)
    ),
    'flags', jsonb_build_object(
      'fiscal_invoicing', v_plan in ('bronze', 'silver'),
      'advanced_reports', v_plan in ('bronze', 'silver'),
      'unlimited_branches', v_plan = 'silver'
    )
  );
end;
$$;

grant execute on function public.check_company_plan_limits(uuid) to authenticated;

create or replace function public.assert_can_create_product(p_company_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_limit int;
  v_cnt int;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if not exists (
    select 1 from public.user_companies uc
    where uc.user_id = auth.uid() and uc.company_id = p_company_id
  ) then
    raise exception 'Sin acceso a la empresa';
  end if;

  select c.plan_type into v_plan from public.companies c where c.id = p_company_id;
  v_limit := public.plan_product_limit(coalesce(v_plan, 'starter'));
  if v_limit is null then
    return;
  end if;
  select count(*)::int into v_cnt from public.products p where p.company_id = p_company_id;
  if v_cnt >= v_limit then
    raise exception 'PLAN_LIMIT_PRODUCTS' using hint = 'upgrade';
  end if;
end;
$$;

grant execute on function public.assert_can_create_product(uuid) to authenticated;
