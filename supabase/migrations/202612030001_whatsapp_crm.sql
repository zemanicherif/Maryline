create table if not exists public.whatsapp_customers (
  id uuid primary key default gen_random_uuid(),
  whatsapp_user_id text not null unique,
  phone_number text,
  name text not null,
  last_inbound_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists whatsapp_customers_last_inbound_idx
  on public.whatsapp_customers (last_inbound_at desc nulls last);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.whatsapp_customers(id) on delete cascade,
  whatsapp_message_id text unique,
  direction text not null check (direction in ('inbound', 'outbound')),
  type text not null check (type in ('text', 'audio', 'document', 'image', 'video', 'location', 'unknown')),
  body text not null default '',
  media_path text,
  mime_type text,
  media_bytes bigint check (media_bytes is null or media_bytes >= 0),
  status text not null default 'received'
    check (status in ('received', 'accepted', 'sent', 'delivered', 'read', 'failed')),
  status_updated_at timestamptz,
  error_code text,
  error_message text,
  sent_by text,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_messages_customer_created_idx
  on public.whatsapp_messages (customer_id, created_at desc);
create index if not exists whatsapp_messages_created_idx
  on public.whatsapp_messages (created_at desc);

create table if not exists public.whatsapp_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.whatsapp_customers(id) on delete cascade,
  order_number text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled')),
  items jsonb not null default '[]'::jsonb,
  total_amount numeric(14, 2) not null default 0 check (total_amount >= 0),
  currency text not null default 'XOF',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists whatsapp_orders_customer_created_idx
  on public.whatsapp_orders (customer_id, created_at desc);

create table if not exists public.whatsapp_scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.whatsapp_customers(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 4096),
  scheduled_for timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'cancelled', 'failed')),
  sent_at timestamptz,
  error_message text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists whatsapp_scheduled_messages_due_idx
  on public.whatsapp_scheduled_messages (scheduled_for)
  where status = 'pending';

create table if not exists public.whatsapp_monthly_usage (
  phone_number_id text not null,
  month_start date not null,
  message_count integer not null default 0 check (message_count between 0 and 1000),
  updated_at timestamptz not null default now(),
  primary key (phone_number_id, month_start)
);

create or replace function public.reserve_whatsapp_monthly_message(
  p_phone_number_id text,
  p_month_start date
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  reserved_count integer;
begin
  insert into public.whatsapp_monthly_usage (phone_number_id, month_start, message_count)
  values (p_phone_number_id, p_month_start, 1)
  on conflict (phone_number_id, month_start)
  do update set
    message_count = public.whatsapp_monthly_usage.message_count + 1,
    updated_at = pg_catalog.now()
  where public.whatsapp_monthly_usage.message_count < 1000
  returning message_count into reserved_count;

  return reserved_count is not null;
end;
$$;

create or replace function public.release_whatsapp_monthly_message(
  p_phone_number_id text,
  p_month_start date
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.whatsapp_monthly_usage
  set message_count = pg_catalog.greatest(message_count - 1, 0),
      updated_at = pg_catalog.now()
  where phone_number_id = p_phone_number_id
    and month_start = p_month_start;
$$;

create or replace function public.claim_due_whatsapp_messages(p_limit integer default 20)
returns setof public.whatsapp_scheduled_messages
language sql
security definer
set search_path = ''
as $$
  with due as (
    select id
    from public.whatsapp_scheduled_messages
    where status = 'pending'
      and scheduled_for <= pg_catalog.now()
    order by scheduled_for
    for update skip locked
    limit pg_catalog.least(pg_catalog.greatest(coalesce(p_limit, 20), 1), 100)
  )
  update public.whatsapp_scheduled_messages as scheduled
  set status = 'processing',
      updated_at = pg_catalog.now()
  from due
  where scheduled.id = due.id
  returning scheduled.*;
$$;

revoke all on function public.reserve_whatsapp_monthly_message(text, date) from public, anon, authenticated;
revoke all on function public.release_whatsapp_monthly_message(text, date) from public, anon, authenticated;
revoke all on function public.claim_due_whatsapp_messages(integer) from public, anon, authenticated;
grant execute on function public.reserve_whatsapp_monthly_message(text, date) to service_role;
grant execute on function public.release_whatsapp_monthly_message(text, date) to service_role;
grant execute on function public.claim_due_whatsapp_messages(integer) to service_role;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'whatsapp_customers',
    'whatsapp_messages',
    'whatsapp_orders',
    'whatsapp_scheduled_messages',
    'whatsapp_monthly_usage'
  ]
  loop
    execute pg_catalog.format('alter table public.%I enable row level security', table_name);
    execute pg_catalog.format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute pg_catalog.format('grant select on table public.%I to authenticated', table_name);
    execute pg_catalog.format('grant all on table public.%I to service_role', table_name);
    execute pg_catalog.format(
      'drop policy if exists %I on public.%I',
      'whatsapp_member_read_' || table_name,
      table_name
    );
    execute pg_catalog.format(
      'create policy %I on public.%I for select to authenticated using ((auth.jwt() -> ''app_metadata'' ->> ''maryline_workspace'') = ''true'')',
      'whatsapp_member_read_' || table_name,
      table_name
    );
  end loop;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'maryline-whatsapp-media',
  'maryline-whatsapp-media',
  false,
  20971520,
  array['audio/ogg', 'audio/opus', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/amr', 'audio/wav', 'audio/x-wav']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
