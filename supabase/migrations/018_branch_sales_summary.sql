-- Resumen de ventas por sucursal (empresa completa).
-- Bypass RLS solo si el usuario es owner/admin/supervisor en user_companies.
create or replace function public.branch_sales_summary(
  p_company_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table(
  branch_id uuid,
  branch_name text,
  branch_code text,
  gross_total numeric,
  sale_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.id as branch_id,
    b.name as branch_name,
    b.code as branch_code,
    coalesce(sum(s.total), 0)::numeric(14, 2) as gross_total,
    count(s.id) as sale_count
  from public.branches b
  left join public.sales s
    on s.branch_id = b.id
    and s.company_id = p_company_id
    and s.created_at >= p_from
    and s.created_at <= p_to
  where b.company_id = p_company_id
    and exists (
      select 1
      from public.user_companies uc
      where uc.user_id = auth.uid()
        and uc.company_id = p_company_id
        and uc.role in ('owner', 'admin', 'supervisor')
    )
  group by b.id, b.name, b.code
  order by b.name asc;
$$;

grant execute on function public.branch_sales_summary(uuid, timestamptz, timestamptz) to authenticated;
