-- Persistencia fiscal del recibo por venta: nombres congelados por línea y snapshot de cliente / impuesto / divisa.

alter table public.sale_items add column if not exists product_name_snapshot text;

comment on column public.sale_items.product_name_snapshot is
  'Nombre comercial grabado en el momento de la venta (no depende de catálogo actual).';

alter table public.sales add column if not exists receipt_customer_snapshot jsonb;
alter table public.sales add column if not exists receipt_tax_snapshot jsonb;
alter table public.sales add column if not exists currency_code varchar(3);

comment on column public.sales.receipt_customer_snapshot is
  'Datos del cliente al cobrar (evita inconsistencias si el maestro cambia).';
comment on column public.sales.receipt_tax_snapshot is
  'Opcional: líneas de impuesto informativas al momento de emitir.';
comment on column public.sales.currency_code is
  'Código ISO de moneda efectiva registrada para el recibo';
