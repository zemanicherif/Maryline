alter table public.whatsapp_customers
  add column if not exists assigned_agent_id text,
  add column if not exists assigned_agent_name text,
  add column if not exists assigned_at timestamptz;

create index if not exists whatsapp_customers_assigned_agent_idx
  on public.whatsapp_customers (assigned_agent_id, updated_at desc);
