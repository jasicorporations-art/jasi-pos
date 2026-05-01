create extension if not exists "uuid-ossp";

create type public.user_role as enum ('admin', 'cashier', 'supervisor');
create type public.payment_method as enum ('cash', 'card', 'mixed');

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.user_role not null default 'cashier',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  barcode text not null unique,
  category_id uuid references public.categories(id),
  cost_price numeric(12,2) not null default 0,
  sale_price numeric(12,2) not null,
  stock numeric(12,3) not null default 0,
  min_stock numeric(12,3) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  opened_by uuid not null references public.users(id),
  closed_by uuid references public.users(id),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_amount numeric(12,2) not null default 0,
  closing_amount numeric(12,2),
  status text not null default 'open'
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  cashier_id uuid not null references public.users(id),
  cash_register_id uuid references public.cash_registers(id),
  total numeric(12,2) not null,
  discount_total numeric(12,2) not null default 0,
  payment_method public.payment_method not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id bigserial primary key,
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(12,3) not null,
  unit_price numeric(12,2) not null,
  discount numeric(12,2) not null default 0
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  movement_type text not null,
  quantity numeric(12,3) not null,
  reason text,
  sale_id uuid references public.sales(id),
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

alter table public.users enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.cash_registers enable row level security;

create policy "authenticated read users" on public.users for select using (auth.role() = 'authenticated');
create policy "authenticated read products" on public.products for select using (auth.role() = 'authenticated');
create policy "authenticated manage sales" on public.sales for all using (auth.role() = 'authenticated');
create policy "authenticated manage sale_items" on public.sale_items for all using (auth.role() = 'authenticated');
create policy "authenticated manage inventory" on public.inventory_movements for all using (auth.role() = 'authenticated');
create policy "authenticated manage registers" on public.cash_registers for all using (auth.role() = 'authenticated');

create or replace function public.handle_sale_inventory()
returns trigger as $$
begin
  update public.products
  set stock = stock - new.quantity,
      updated_at = now()
  where id = new.product_id;

  insert into public.inventory_movements(product_id, movement_type, quantity, reason, sale_id)
  values (new.product_id, 'out', new.quantity, 'sale', new.sale_id);

  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_sale_items_inventory on public.sale_items;
create trigger trg_sale_items_inventory
after insert on public.sale_items
for each row
execute function public.handle_sale_inventory();
