create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  code text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, code)
);

create table if not exists public.user_branches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  role text not null default 'cashier',
  created_at timestamptz not null default now(),
  unique (user_id, branch_id)
);

alter table public.sales add column if not exists branch_id uuid references public.branches(id);
alter table public.inventory_movements add column if not exists branch_id uuid references public.branches(id);
alter table public.cash_registers add column if not exists branch_id uuid references public.branches(id);

create or replace function public.current_branch_ids()
returns setof uuid
language sql
stable
as $$
  select ub.branch_id
  from public.user_branches ub
  where ub.user_id = auth.uid();
$$;

alter table public.branches enable row level security;
alter table public.user_branches enable row level security;

create policy "branches by membership" on public.branches
for select using (id in (select public.current_branch_ids()));

create policy "user branches by auth user" on public.user_branches
for select using (user_id = auth.uid());

drop policy if exists "sales by company membership" on public.sales;
drop policy if exists "inventory by company membership" on public.inventory_movements;
drop policy if exists "registers by company membership" on public.cash_registers;
drop policy if exists "sale_items by sale company membership" on public.sale_items;

create policy "sales by branch membership" on public.sales
for all
using (
  company_id in (select public.current_company_ids())
  and branch_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and branch_id in (select public.current_branch_ids())
);

create policy "inventory by branch membership" on public.inventory_movements
for all
using (
  company_id in (select public.current_company_ids())
  and branch_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and branch_id in (select public.current_branch_ids())
);

create policy "registers by branch membership" on public.cash_registers
for all
using (
  company_id in (select public.current_company_ids())
  and branch_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and branch_id in (select public.current_branch_ids())
);

create policy "sale_items by sale branch membership" on public.sale_items
for all
using (
  exists (
    select 1 from public.sales s
    where s.id = sale_id
      and s.company_id in (select public.current_company_ids())
      and s.branch_id in (select public.current_branch_ids())
  )
)
with check (
  exists (
    select 1 from public.sales s
    where s.id = sale_id
      and s.company_id in (select public.current_company_ids())
      and s.branch_id in (select public.current_branch_ids())
  )
);
