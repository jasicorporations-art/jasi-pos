insert into public.categories (name)
values ('Repuestos')
on conflict (name) do nothing;
