create table if not exists public.whatsapp_team_reminders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.whatsapp_customers(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  remind_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'done', 'cancelled')),
  created_by text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists whatsapp_team_reminders_due_idx
  on public.whatsapp_team_reminders (remind_at)
  where status = 'pending';
create index if not exists whatsapp_team_reminders_customer_idx
  on public.whatsapp_team_reminders (customer_id, remind_at);

alter table public.whatsapp_team_reminders enable row level security;
revoke all on table public.whatsapp_team_reminders from public, anon, authenticated;
grant select on table public.whatsapp_team_reminders to authenticated;
grant all on table public.whatsapp_team_reminders to service_role;

drop policy if exists whatsapp_member_read_whatsapp_team_reminders
  on public.whatsapp_team_reminders;
create policy whatsapp_member_read_whatsapp_team_reminders
  on public.whatsapp_team_reminders
  for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'maryline_workspace') = 'true');

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_publication
    where pubname = 'supabase_realtime'
  ) then
    raise exception 'La publication Supabase Realtime supabase_realtime est absente.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'whatsapp_team_reminders'
  ) then
    alter publication supabase_realtime add table public.whatsapp_team_reminders;
  end if;
end;
$$;
