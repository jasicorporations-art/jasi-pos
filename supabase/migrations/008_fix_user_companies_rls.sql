-- Fix for 500 errors on user_companies reads caused by complex RLS recursion.
-- This keeps access safe and predictable:
-- 1) user reads own memberships
-- 2) super admin can read all
-- 3) users can read company memberships for companies they belong to

drop policy if exists "memberships read with role model" on public.user_companies;
drop policy if exists "memberships create with role model" on public.user_companies;
drop policy if exists "memberships update with role model" on public.user_companies;
drop policy if exists "memberships by auth user" on public.user_companies;

create policy "user_companies_select_stable" on public.user_companies
for select
using (
  public.is_super_admin()
  or user_id = auth.uid()
  or company_id in (select public.current_company_ids())
);

create policy "user_companies_insert_super_admin_only" on public.user_companies
for insert
with check (public.is_super_admin());

create policy "user_companies_update_super_admin_only" on public.user_companies
for update
using (public.is_super_admin())
with check (public.is_super_admin());
