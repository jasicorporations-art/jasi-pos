create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid references public.companies(id),
  branch_id uuid references public.branches(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_actor on public.audit_logs(actor_user_id, created_at desc);
create index if not exists idx_audit_logs_company_branch on public.audit_logs(company_id, branch_id, created_at desc);

alter table public.audit_logs enable row level security;

create policy "audit logs read by scope" on public.audit_logs
for select
using (
  public.is_super_admin()
  or actor_user_id = auth.uid()
  or (
    company_id in (select public.current_company_ids())
    and (
      branch_id is null
      or branch_id in (select public.current_branch_ids())
    )
  )
);

create policy "audit logs insert own events" on public.audit_logs
for insert
with check (
  actor_user_id = auth.uid()
  and (
    company_id is null
    or company_id in (select public.current_company_ids())
  )
  and (
    branch_id is null
    or branch_id in (select public.current_branch_ids())
  )
);
