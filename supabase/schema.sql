create table if not exists public.maryline_crm_state (
  id text primary key check (id = 'main'),
  state jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.maryline_crm_state enable row level security;
revoke all on public.maryline_crm_state from anon, authenticated;
grant all on public.maryline_crm_state to service_role;
