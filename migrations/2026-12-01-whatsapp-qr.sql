-- WhatsApp QR (el +507 6560-9158 vinculado como dispositivo, igual que WhatsApp Web).
--
-- whatsapp_eventos ya existia para la API de Meta. Se reutiliza: ahora tambien
-- guarda los cambios de conexion ('conexion') y de quien es cada mensaje.

alter table public.whatsapp_eventos add column if not exists user_id text
  references public.users(id) on delete set null;

comment on table public.whatsapp_eventos is
  'Avisos entrantes de WhatsApp QR. Solo mensajes del equipo y cambios de conexion: lo que escriben las familias se descarta en la Edge Function whatsapp. Sin politicas: no se lee desde el cliente.';

-- Lo que sale. Sirve para saber que se envio, a quien y si fallo, sin depender
-- de la memoria del telefono.
create table if not exists public.whatsapp_envios (
  id          bigserial primary key,
  user_id     text references public.users(id) on delete set null,
  numero      text not null,
  motivo      text not null,               -- 'prueba' | 'recordatorio' | 'respuesta'
  texto       text not null,
  mensaje_id  text,
  ok          boolean not null default true,
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists whatsapp_envios_user_idx on public.whatsapp_envios (user_id, created_at desc);

-- RLS activo y SIN politicas: escribe solo la funcion (service_role). El panel
-- de cumplimiento lee recordatorios, no este registro.
alter table public.whatsapp_envios enable row level security;

-- Conectar el WhatsApp del centro es darle al sistema ese numero: solo
-- administracion.
insert into public.permissions (key, grupo, descripcion)
values ('whatsapp:manage', 'Administración', 'Conectar el WhatsApp del centro')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
values ('admin', 'whatsapp:manage')
on conflict do nothing;
