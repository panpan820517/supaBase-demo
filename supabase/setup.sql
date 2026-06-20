create extension if not exists "pgcrypto";

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  company text not null,
  phone text,
  status text not null default 'active' check (status in ('active', 'pending', 'inactive')),
  city text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  sku text not null unique,
  category text not null,
  price numeric(10,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  status text not null default 'on_sale' check (status in ('on_sale', 'draft', 'archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  total_amount numeric(10,2) not null check (total_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'shipped', 'cancelled')),
  ordered_at timestamptz not null default now()
);

create index if not exists customers_owner_id_idx on public.customers (owner_id);
create index if not exists products_owner_id_idx on public.products (owner_id);
create index if not exists orders_owner_id_idx on public.orders (owner_id);
create index if not exists orders_customer_id_idx on public.orders (customer_id);
create index if not exists orders_product_id_idx on public.orders (product_id);

alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.orders to authenticated;

drop policy if exists "customers_owner_select" on public.customers;
create policy "customers_owner_select"
on public.customers
for select
to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "customers_owner_insert" on public.customers;
create policy "customers_owner_insert"
on public.customers
for insert
to authenticated
with check ((select auth.uid()) = owner_id);

drop policy if exists "customers_owner_update" on public.customers;
create policy "customers_owner_update"
on public.customers
for update
to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

drop policy if exists "customers_owner_delete" on public.customers;
create policy "customers_owner_delete"
on public.customers
for delete
to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "products_owner_select" on public.products;
create policy "products_owner_select"
on public.products
for select
to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "products_owner_insert" on public.products;
create policy "products_owner_insert"
on public.products
for insert
to authenticated
with check ((select auth.uid()) = owner_id);

drop policy if exists "products_owner_update" on public.products;
create policy "products_owner_update"
on public.products
for update
to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

drop policy if exists "products_owner_delete" on public.products;
create policy "products_owner_delete"
on public.products
for delete
to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "orders_owner_select" on public.orders;
create policy "orders_owner_select"
on public.orders
for select
to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "orders_owner_insert" on public.orders;
create policy "orders_owner_insert"
on public.orders
for insert
to authenticated
with check ((select auth.uid()) = owner_id);

drop policy if exists "orders_owner_update" on public.orders;
create policy "orders_owner_update"
on public.orders
for update
to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

drop policy if exists "orders_owner_delete" on public.orders;
create policy "orders_owner_delete"
on public.orders
for delete
to authenticated
using ((select auth.uid()) = owner_id);

create or replace function public.seed_demo_workspace()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  customer_a uuid;
  customer_b uuid;
  product_a uuid;
  product_b uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if exists (select 1 from public.customers where owner_id = current_user_id limit 1) then
    return;
  end if;

  insert into public.customers (owner_id, name, company, phone, status, city)
  values
    (current_user_id, 'Alice Chen', 'Northline Home', '13800001001', 'active', 'Shanghai'),
    (current_user_id, 'Brian Zhou', 'Stone Cloud Tech', '13800001002', 'active', 'Hangzhou');

  select id into customer_a
  from public.customers
  where owner_id = current_user_id and name = 'Alice Chen'
  limit 1;

  select id into customer_b
  from public.customers
  where owner_id = current_user_id and name = 'Brian Zhou'
  limit 1;

  insert into public.products (owner_id, name, sku, category, price, stock, status)
  values
    (current_user_id, 'Ergo Chair', concat('CHAIR-', substr(replace(current_user_id::text, '-', ''), 1, 6)), 'Furniture', 399.00, 18, 'on_sale'),
    (current_user_id, 'Meeting Desk', concat('DESK-', substr(replace(current_user_id::text, '-', ''), 1, 6)), 'Workspace', 259.00, 9, 'on_sale');

  select id into product_a
  from public.products
  where owner_id = current_user_id and name = 'Ergo Chair'
  limit 1;

  select id into product_b
  from public.products
  where owner_id = current_user_id and name = 'Meeting Desk'
  limit 1;

  insert into public.orders (owner_id, customer_id, product_id, quantity, total_amount, status)
  values
    (current_user_id, customer_a, product_a, 2, 798.00, 'paid'),
    (current_user_id, customer_b, product_b, 1, 259.00, 'pending');
end;
$$;

grant execute on function public.seed_demo_workspace() to authenticated;
