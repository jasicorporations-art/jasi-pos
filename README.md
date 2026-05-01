# Jasi Supermarket POS

Base de software comercial POS para supermercado con arquitectura offline-first.

## Stack

- React + TypeScript + TailwindCSS
- Supabase (PostgreSQL + Auth + Realtime)
- Electron (desktop wrapper para caja)
- Repositorios modulares + stores por dominio

## Módulos implementados en este primer paso

- Estructura base por capas (`modules`, `pages`, `shared`, `lib`)
- Autenticación real con Supabase Auth
- Ruteo protegido por sesión y roles preparados
- POS básico funcional:
  - Escaneo por código de barras
  - Búsqueda rápida de productos
  - Carrito en tiempo real
  - Descuento por item
  - Cobro y persistencia de venta
- Offline-first inicial:
  - Cola local de ventas pendientes
  - Reintento de sincronización automático
  - Estrategia simple de conflicto (LWW)
- Esquema SQL productivo en `supabase/migrations/001_init.sql`
- Multiempresa SaaS por tenant en `supabase/migrations/002_multiempresa.sql`
- Soporte multi-sucursal por empresa en `supabase/migrations/003_sucursales.sql`
- Roles y control de acceso (`super_admin`, `admin`, `vendor`) en `supabase/migrations/004_roles_admin.sql`
- Auditoría de acciones por usuario en `supabase/migrations/005_audit_logs.sql`
- Módulo contable financiero (ledger/FIFO/impuestos/gastos/merma/XZ) en `supabase/migrations/006_accounting.sql`
- Onboarding de negocio (empresa+sucursal por usuario nuevo) en `supabase/migrations/007_business_onboarding.sql`
- Clientes CRM + facturación vinculada y metadata JSONB en `supabase/migrations/010_customers_and_invoicing.sql`
- Personalización por giro de negocio (`business_type`) en `supabase/migrations/011_business_type_personalization.sql`
- Procesamiento de pagos (efectivo/tarjeta/mixto, voucher y arqueo) en `supabase/migrations/012_payment_processing.sql`

## Estructura del proyecto

```
.
├── electron/
├── src/
│   ├── lib/
│   ├── modules/
│   │   ├── auth/
│   │   └── pos/
│   ├── pages/
│   │   ├── login/
│   │   └── pos/
│   ├── shared/
│   └── types/
└── supabase/
    └── migrations/
```

## Setup

1. Copiar variables:
   - `cp .env.example .env`
2. Instalar dependencias:
   - `npm install`
3. Ejecutar app web:
   - `npm run dev`
4. Ejecutar modo desktop:
   - `npm run electron:dev`
5. Aplicar SQL en Supabase:
   - Ejecutar en orden:
     - `supabase/migrations/001_init.sql`
     - `supabase/migrations/002_multiempresa.sql`
     - `supabase/migrations/003_sucursales.sql`
     - `supabase/migrations/004_roles_admin.sql`
     - `supabase/migrations/005_audit_logs.sql`
     - `supabase/migrations/006_accounting.sql`
     - `supabase/migrations/007_business_onboarding.sql`
     - `supabase/migrations/008_fix_user_companies_rls.sql`
     - `supabase/migrations/009_add_repuestos_category.sql`
     - `supabase/migrations/010_customers_and_invoicing.sql`
     - `supabase/migrations/011_business_type_personalization.sql`
     - `supabase/migrations/012_payment_processing.sql`

## Próximos pasos recomendados

- Implementar `inventory` completo (CRUD + alertas de bajo stock).
- Agregar tabla de tiendas/sucursales y partición por `store_id`.
- Integrar impresión térmica ESC/POS vía bridge de Electron.
- Migrar cola offline a SQLite real en proceso principal de Electron.
- Endurecer RLS por rol (`admin`, `supervisor`, `cashier`).
