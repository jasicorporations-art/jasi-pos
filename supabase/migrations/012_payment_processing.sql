alter table public.sales add column if not exists cash_amount numeric(14,2) not null default 0;
alter table public.sales add column if not exists card_amount numeric(14,2) not null default 0;
alter table public.sales add column if not exists payment_reference text;
alter table public.sales add column if not exists payment_provider text;
alter table public.sales add column if not exists payment_status text not null default 'manual_confirmed';

alter table public.daily_ledger add column if not exists cash_sales numeric(14,2) not null default 0;
alter table public.daily_ledger add column if not exists card_sales numeric(14,2) not null default 0;

create or replace function public.handle_sales_payment_ledger()
returns trigger
language plpgsql
as $$
declare
  v_sale_date date;
begin
  v_sale_date := (new.created_at at time zone 'UTC')::date;

  perform public.ensure_daily_ledger_row(new.company_id, new.branch_id, v_sale_date);

  update public.daily_ledger
  set cash_sales = cash_sales + coalesce(new.cash_amount, 0),
      card_sales = card_sales + coalesce(new.card_amount, 0)
  where date = v_sale_date
    and store_id = new.branch_id
    and company_id = new.company_id;

  return new;
end;
$$;

drop trigger if exists trg_sales_payment_ledger on public.sales;
create trigger trg_sales_payment_ledger
after insert on public.sales
for each row
execute function public.handle_sales_payment_ledger();
