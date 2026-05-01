create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.branches(id) on delete cascade,
  nombre_completo_o_razon_social text not null,
  identificacion_fiscal text,
  telefono text,
  email text,
  direccion text,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.sales add column if not exists customer_id uuid references public.customers(id);
alter table public.sales add column if not exists invoice_type text not null default 'ticket_simple';
alter table public.products add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists idx_customers_company_store on public.customers(company_id, store_id);
create index if not exists idx_customers_fiscal on public.customers(identificacion_fiscal);

alter table public.customers enable row level security;

create policy "customers by tenant scope" on public.customers
for all
using (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
)
with check (
  company_id in (select public.current_company_ids())
  and store_id in (select public.current_branch_ids())
);
