-- Permite que un administrador de empresa cree nuevas sucursales y obtenga membresía automática.
-- INSERT directo en branches está bloqueado por RLS; se usa función SECURITY DEFINER.

create or replace function public.create_branch_for_company(
  p_company_id uuid,
  p_name text,
  p_code text,
  p_business_type text default 'general'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch_id uuid;
  v_code text;
  v_name text;
  v_bt text;
  v_allowed boolean;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  v_allowed := public.is_super_admin()
    or exists (
      select 1
      from public.user_companies uc
      where uc.user_id = auth.uid()
        and uc.company_id = p_company_id
        and uc.role = 'admin'
    );

  if not v_allowed then
    raise exception 'Solo administradores pueden crear sucursales en esta empresa';
  end if;

  v_name := trim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'El nombre de la sucursal es obligatorio';
  end if;

  v_code := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '-', 'g'));
  if v_code = '' then
    raise exception 'El código interno es obligatorio (ej. CENTRO-NORTE)';
  end if;

  v_bt := lower(coalesce(nullif(trim(p_business_type), ''), 'general'));

  if v_bt not in ('general', 'supermercado', 'ferreteria', 'repuestos', 'ropa') then
    v_bt := 'general';
  end if;

  insert into public.branches(company_id, name, code, business_type)
  values (p_company_id, v_name, v_code, v_bt)
  returning id into v_branch_id;

  insert into public.user_branches(user_id, company_id, branch_id, role)
  values (auth.uid(), p_company_id, v_branch_id, 'manager')
  on conflict (user_id, branch_id) do update set role = excluded.role;

  return v_branch_id;
exception
  when unique_violation then
    raise exception 'Ya existe una sucursal con ese código en esta empresa';
end;
$$;

grant execute on function public.create_branch_for_company(uuid, text, text, text) to authenticated;
