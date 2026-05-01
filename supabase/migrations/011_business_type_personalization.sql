alter table public.companies add column if not exists business_type text not null default 'general';
alter table public.branches add column if not exists business_type text not null default 'general';

create or replace function public.seed_default_categories_for_business(
  p_business_type text
)
returns text[]
language sql
immutable
as $$
  select case lower(coalesce(p_business_type, 'general'))
    when 'supermercado' then array['Abarrotes', 'Bebidas', 'Lácteos', 'Panadería', 'Limpieza', 'Snacks']
    when 'ferreteria' then array['Herramientas', 'Electricidad', 'Pinturas', 'Plomería', 'Tornillería']
    when 'repuestos' then array['Motor', 'Frenos', 'Suspensión', 'Eléctrico', 'Transmisión']
    when 'ropa' then array['Caballeros', 'Damas', 'Niños', 'Calzado', 'Accesorios']
    else array['General']
  end;
$$;

create or replace function public.initialize_business_for_current_user(
  p_company_name text,
  p_phone text,
  p_rnc text,
  p_address text,
  p_branch_name text,
  p_branch_code text,
  p_business_type text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_branch_id uuid;
  v_slug text;
  v_category_name text;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  if trim(coalesce(p_company_name, '')) = '' then
    raise exception 'El nombre del negocio es obligatorio';
  end if;

  v_slug := public.slugify(p_company_name) || '-' || substr(md5(gen_random_uuid()::text), 1, 6);

  insert into public.companies(name, slug, phone, rnc, address, business_type)
  values (
    p_company_name,
    v_slug,
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_rnc, '')), ''),
    nullif(trim(coalesce(p_address, '')), ''),
    lower(coalesce(nullif(trim(p_business_type), ''), 'general'))
  )
  returning id into v_company_id;

  insert into public.user_companies(user_id, company_id, role)
  values (auth.uid(), v_company_id, 'admin')
  on conflict (user_id, company_id) do update set role = excluded.role;

  insert into public.branches(company_id, name, code, business_type)
  values (
    v_company_id,
    coalesce(nullif(trim(coalesce(p_branch_name, '')), ''), 'Sucursal Principal'),
    coalesce(nullif(trim(coalesce(p_branch_code, '')), ''), 'MAIN'),
    lower(coalesce(nullif(trim(p_business_type), ''), 'general'))
  )
  returning id into v_branch_id;

  insert into public.user_branches(user_id, company_id, branch_id, role)
  values (auth.uid(), v_company_id, v_branch_id, 'manager')
  on conflict (user_id, branch_id) do update set role = excluded.role;

  foreach v_category_name in array public.seed_default_categories_for_business(p_business_type)
  loop
    insert into public.categories(name)
    values (v_category_name)
    on conflict (name) do nothing;
  end loop;

  return v_company_id;
end;
$$;

grant execute on function public.initialize_business_for_current_user(text, text, text, text, text, text, text) to authenticated;
