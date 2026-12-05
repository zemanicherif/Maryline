create or replace function public.claim_due_whatsapp_messages(p_limit integer default 20)
returns setof public.whatsapp_scheduled_messages
language sql
security definer
set search_path = ''
as $$
  with due as (
    select id
    from public.whatsapp_scheduled_messages
    where scheduled_for <= pg_catalog.now()
      and (
        status = 'pending'
        or (status = 'processing' and updated_at < pg_catalog.now() - interval '10 minutes')
      )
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
