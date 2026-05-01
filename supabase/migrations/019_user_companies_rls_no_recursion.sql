-- user_companies.policy usaba current_company_ids(), que hace SELECT sobre user_companies
-- con las mismas políticas RLS → recursión infinita y 500 desde PostgREST al iniciar sesión.

create or replace function public.user_company_ids_for_me()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select uc.company_id
  from public.user_companies uc
  where uc.user_id = auth.uid();
$$;

comment on function public.user_company_ids_for_me() is 'IDs de empresas del usuario; SECURITY DEFINER evita recursión en RLS de user_companies.';

grant execute on function public.user_company_ids_for_me() to authenticated;

drop policy if exists "user_companies_select_stable" on public.user_companies;

create policy "user_companies_select_stable" on public.user_companies
for select
using (
  public.is_super_admin()
  or user_id = auth.uid()
  or company_id in (select public.user_company_ids_for_me())
);
