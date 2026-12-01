delete from public.role_permissions where permission_key = 'whatsapp:manage';
delete from public.permissions where key = 'whatsapp:manage';
drop table if exists public.whatsapp_envios;
alter table public.whatsapp_eventos drop column if exists user_id;
comment on table public.whatsapp_eventos is
  'Avisos entrantes de WhatsApp. Escribe la Edge Function whatsapp; no se lee desde el cliente.';
