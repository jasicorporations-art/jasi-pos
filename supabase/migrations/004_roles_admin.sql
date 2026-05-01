alter table public.users add column if not exists email text unique;

create table if not exists public.platform_super_admins (
  user_id uuid primary key references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_super_admin()
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.platform_super_admins psa
    where psa.user_id = auth.uid()
  );
$$;

create or replace function public.sync_public_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, full_name, email, role, is_active, created_at, updated_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    'cashier',
    true,
    now(),
    now()
  )
  on conflict (id) do update
  set full_name = excluded.full_name,
      email = excluded.email,
      updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert or update on auth.users
for each row execute function public.sync_public_user();

create or replace function public.assign_user_to_company(
  p_email text,
  p_company_id uuid,
  p_role text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_caller_is_super_admin boolean;
  v_caller_is_company_admin boolean;
begin
  if p_role not in ('admin', 'vendor') then
    raise exception 'Role inválido. Solo admin o vendor.';
  end if;

  v_caller_is_super_admin := public.is_super_admin();
  v_caller_is_company_admin := exists (
    select 1
    from public.user_companies uc
    where uc.user_id = auth.uid()
      and uc.company_id = p_company_id
      and uc.role = 'admin'
  );

  if not (v_caller_is_super_admin or v_caller_is_company_admin) then
    raise exception 'Sin permisos para asignar usuarios en esta empresa.';
  end if;

  select u.id into v_user_id
  from public.users u
  where lower(u.email) = lower(p_email)
  limit 1;

  if v_user_id is null then
    return 'El usuario no existe aún. Debe registrarse primero.';
  end if;

  insert into public.user_companies(user_id, company_id, role)
  values (v_user_id, p_company_id, p_role)
  on conflict (user_id, company_id) do update
  set role = excluded.role;

  return 'Acceso actualizado correctamente.';
end;
$$;

grant execute on function public.assign_user_to_company(text, uuid, text) to authenticated;

drop policy if exists "authenticated read users" on public.users;
create policy "users read with role model" on public.users
for select
using (
  public.is_super_admin()
  or id = auth.uid()
  or exists (
    select 1
    from public.user_companies uc
    join public.user_companies me
      on me.company_id = uc.company_id
    where uc.user_id = users.id
      and me.user_id = auth.uid()
      and me.role = 'admin'
  )
);

drop policy if exists "memberships by auth user" on public.user_companies;
drop policy if exists "memberships create with role model" on public.user_companies;
drop policy if exists "memberships update with role model" on public.user_companies;
create policy "memberships read with role model" on public.user_companies
for select
using (
  public.is_super_admin()
  or user_id = auth.uid()
  or (
    company_id in (select public.current_company_ids())
    and exists (
      select 1 from public.user_companies me
      where me.user_id = auth.uid()
        and me.company_id = user_companies.company_id
        and me.role = 'admin'
    )
  )
);

create policy "memberships create with role model" on public.user_companies
for insert
with check (
  public.is_super_admin()
  or (
    company_id in (select public.current_company_ids())
    and role in ('admin', 'vendor')
    and exists (
      select 1 from public.user_companies me
      where me.user_id = auth.uid()
        and me.company_id = user_companies.company_id
        and me.role = 'admin'
    )
  )
);

create policy "memberships update with role model" on public.user_companies
for update
using (
  public.is_super_admin()
  or (
    company_id in (select public.current_company_ids())
    and exists (
      select 1 from public.user_companies me
      where me.user_id = auth.uid()
        and me.company_id = user_companies.company_id
        and me.role = 'admin'
    )
  )
)
with check (
  public.is_super_admin()
  or role in ('admin', 'vendor')
);
