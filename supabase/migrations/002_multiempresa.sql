create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.user_companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  role text not null default 'cashier',
  created_at timestamptz not null default now(),
  unique (user_id, company_id)
);

alter table public.products add column if not exists company_id uuid references public.companies(id);
alter table public.sales add column if not exists company_id uuid references public.companies(id);
alter table public.inventory_movements add column if not exists company_id uuid references public.companies(id);
alter table public.cash_registers add column if not exists company_id uuid references public.companies(id);

create or replace function public.current_company_ids()
returns setof uuid
language sql
stable
as $$
  select uc.company_id
  from public.user_companies uc
  where uc.user_id = auth.uid();
$$;

alter table public.companies enable row level security;
alter table public.user_companies enable row level security;

drop policy if exists "authenticated read products" on public.products;
drop policy if exists "authenticated manage sales" on public.sales;
drop policy if exists "authenticated manage inventory" on public.inventory_movements;
drop policy if exists "authenticated manage registers" on public.cash_registers;
drop policy if exists "authenticated manage sale_items" on public.sale_items;

create policy "companies by membership" on public.companies
for select using (id in (select public.current_company_ids()));

create policy "memberships by auth user" on public.user_companies
for select using (user_id = auth.uid());

create policy "products by company membership" on public.products
for all
using (company_id in (select public.current_company_ids()))
with check (company_id in (select public.current_company_ids()));

create policy "sales by company membership" on public.sales
for all
using (company_id in (select public.current_company_ids()))
with check (company_id in (select public.current_company_ids()));

create policy "sale_items by sale company membership" on public.sale_items
for all
using (
  exists (
    select 1 from public.sales s
    where s.id = sale_id
      and s.company_id in (select public.current_company_ids())
  )
)
with check (
  exists (
    select 1 from public.sales s
    where s.id = sale_id
      and s.company_id in (select public.current_company_ids())
  )
);

create policy "inventory by company membership" on public.inventory_movements
for all
using (company_id in (select public.current_company_ids()))
with check (company_id in (select public.current_company_ids()));

create policy "registers by company membership" on public.cash_registers
for all
using (company_id in (select public.current_company_ids()))
with check (company_id in (select public.current_company_ids()));
