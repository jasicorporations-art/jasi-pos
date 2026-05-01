-- Catálogo de monedas soportadas (solo lectura para authenticated).
-- En JASI la tienda física es public.branches; la moneda base contable/POS por negocio vive en public.companies.currency_code.
-- Vista public.stores expone cada sucursal con el currency_code vigente del negocio.

create table if not exists public.supported_currencies (
  code varchar(3) primary key constraint supported_currencies_code_fmt check (
    upper(trim(code)) = code and char_length(trim(code)) = 3
  ),
  name_es text not null,
  symbol text not null,
  decimal_places smallint not null check (decimal_places >= 0 and decimal_places <= 4),
  flag_emoji text not null default ''
);

insert into public.supported_currencies (code, name_es, symbol, decimal_places, flag_emoji) values
  ('DOP', 'Peso Dominicano', 'RD$', 2, '🇩🇴'),
  ('USD', 'Dólar estadounidense', '$', 2, '🇺🇸'),
  ('EUR', 'Euro', '€', 2, '🇪🇺'),
  ('MXN', 'Peso mexicano', '$', 2, '🇲🇽'),
  ('COP', 'Peso colombiano', '$', 0, '🇨🇴')
on conflict (code) do update set
  name_es = excluded.name_es,
  symbol = excluded.symbol,
  decimal_places = excluded.decimal_places,
  flag_emoji = excluded.flag_emoji;

alter table public.companies
  add column if not exists currency_code varchar(3) not null default 'DOP'
    references public.supported_currencies (code);

update public.companies
set currency_code = 'DOP'
where currency_code is null;

alter table public.supported_currencies enable row level security;

drop policy if exists "supported currencies read authenticated" on public.supported_currencies;
create policy "supported currencies read authenticated"
on public.supported_currencies
for select to authenticated
using (true);

create or replace view public.stores as
select
  b.id,
  b.company_id,
  b.name,
  b.code,
  b.is_active,
  b.created_at,
  upper(trim(c.currency_code)) as currency_code
from public.branches b
join public.companies c on c.id = b.company_id;

grant select on public.stores to authenticated;

drop function if exists public.update_company_profile(uuid, text, text, text, text, text);

create or replace function public.update_company_profile(
  p_company_id uuid,
  p_name text,
  p_phone text,
  p_rnc text,
  p_address text,
  p_business_type text,
  p_currency_code text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bt text := lower(trim(coalesce(p_business_type, 'general')));
  v_curr text := upper(trim(coalesce(p_currency_code, 'DOP')));
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  if not exists (
    select 1 from public.user_companies uc
    where uc.user_id = auth.uid()
      and uc.company_id = p_company_id
      and uc.role in ('owner', 'admin', 'supervisor')
  ) then
    raise exception 'Sin permiso para editar esta empresa';
  end if;

  if trim(coalesce(p_name, '')) = '' then
    raise exception 'El nombre del negocio es obligatorio';
  end if;

  if v_bt not in ('general', 'supermercado', 'ferreteria', 'repuestos', 'ropa') then
    v_bt := 'general';
  end if;

  if not exists (
    select 1 from public.supported_currencies sc where sc.code = v_curr
  ) then
    raise exception 'Moneda no soportada: %', v_curr;
  end if;

  update public.companies set
    name = trim(p_name),
    phone = nullif(trim(coalesce(p_phone, '')), ''),
    rnc = nullif(trim(coalesce(p_rnc, '')), ''),
    address = nullif(trim(coalesce(p_address, '')), ''),
    business_type = v_bt,
    currency_code = v_curr
  where id = p_company_id;

  update public.branches
  set business_type = v_bt
  where company_id = p_company_id;
end;
$$;

grant execute on function public.update_company_profile(uuid, text, text, text, text, text, text) to authenticated;
