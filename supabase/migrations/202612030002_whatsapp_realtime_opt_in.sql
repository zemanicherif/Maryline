alter table public.whatsapp_customers
  add column if not exists whatsapp_opted_in boolean not null default false,
  add column if not exists opted_in_at timestamptz;

update storage.buckets
set allowed_mime_types = array[
  'audio/ogg',
  'audio/opus',
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/amr',
  'audio/wav',
  'audio/x-wav',
  'audio/webm'
]
where id = 'maryline-whatsapp-media';

do $$
declare
  table_name text;
begin
  if not exists (
    select 1
    from pg_catalog.pg_publication
    where pubname = 'supabase_realtime'
  ) then
    raise exception 'La publication Supabase Realtime supabase_realtime est absente.';
  end if;

  foreach table_name in array array[
    'whatsapp_customers',
    'whatsapp_messages',
    'whatsapp_orders',
    'whatsapp_scheduled_messages',
    'whatsapp_monthly_usage'
  ]
  loop
    if not exists (
      select 1
      from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute pg_catalog.format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
