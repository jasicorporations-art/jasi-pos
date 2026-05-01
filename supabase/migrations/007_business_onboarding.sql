alter table public.companies add column if not exists phone text;
alter table public.companies add column if not exists rnc text;
alter table public.companies add column if not exists address text;

create or replace function public.slugify(input text)
returns text
language sql
immutable
as $$
  select trim(both '-' from regexp_replace(lower(coalesce(input, 'negocio')), '[^a-z0-9]+', '-', 'g'));
$$;

create or replace function public.initialize_business_for_current_user(
  p_company_name text,
  p_phone text,
  p_rnc text,
  p_address text,
  p_branch_name text,
  p_branch_code text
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
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  if trim(coalesce(p_company_name, '')) = '' then
    raise exception 'El nombre del negocio es obligatorio';
  end if;

  v_slug := public.slugify(p_company_name) || '-' || substr(md5(gen_random_uuid()::text), 1, 6);

  insert into public.companies(name, slug, phone, rnc, address)
  values (p_company_name, v_slug, nullif(trim(coalesce(p_phone, '')), ''), nullif(trim(coalesce(p_rnc, '')), ''), nullif(trim(coalesce(p_address, '')), ''))
  returning id into v_company_id;

  insert into public.user_companies(user_id, company_id, role)
  values (auth.uid(), v_company_id, 'admin')
  on conflict (user_id, company_id) do update set role = excluded.role;

  insert into public.branches(company_id, name, code)
  values (
    v_company_id,
    coalesce(nullif(trim(coalesce(p_branch_name, '')), ''), 'Sucursal Principal'),
    coalesce(nullif(trim(coalesce(p_branch_code, '')), ''), 'MAIN')
  )
  returning id into v_branch_id;

  insert into public.user_branches(user_id, company_id, branch_id, role)
  values (auth.uid(), v_company_id, v_branch_id, 'manager')
  on conflict (user_id, branch_id) do update set role = excluded.role;

  return v_company_id;
end;
$$;

grant execute on function public.initialize_business_for_current_user(text, text, text, text, text, text) to authenticated;
