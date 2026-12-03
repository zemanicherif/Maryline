alter table public.whatsapp_messages
  drop constraint if exists whatsapp_messages_status_check;

alter table public.whatsapp_messages
  add constraint whatsapp_messages_status_check
  check (status in ('received', 'accepted', 'sent', 'delivered', 'read', 'played', 'failed'));
