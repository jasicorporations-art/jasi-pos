-- Perfil público editable de empresa (solo columnas permitidas).
create or replace function public.update_company_profile(
  p_company_id uuid,
  p_name text,
  p_phone text,
  p_rnc text,
  p_address text,
  p_business_type text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bt text := lower(trim(coalesce(p_business_type, 'general')));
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

  update public.companies set
    name = trim(p_name),
    phone = nullif(trim(coalesce(p_phone, '')), ''),
    rnc = nullif(trim(coalesce(p_rnc, '')), ''),
    address = nullif(trim(coalesce(p_address, '')), ''),
    business_type = v_bt
  where id = p_company_id;

  update public.branches
  set business_type = v_bt
  where company_id = p_company_id;
end;
$$;

grant execute on function public.update_company_profile(uuid, text, text, text, text, text) to authenticated;
