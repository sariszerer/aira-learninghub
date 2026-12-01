-- Agente de cumplimiento: que cada sesion dada quede registrada.
--
-- Cada noche la Edge Function `recordatorios` cruza la agenda del centro (las
-- citas ya pasadas y no canceladas) con las sesiones registradas. Lo que falta
-- se le recuerda a la terapeuta en tres niveles: el mismo dia, a los dos dias y
-- a los cuatro, este ultimo con aviso a direccion. Los canales suben con el
-- nivel: WhatsApp siempre; correo desde el 2; llamada en el 3 (correo y llamada
-- solo si estan configurados en el servidor).
--
-- Los mensajes NO llevan el nombre del nino: fecha y hora bastan para que la
-- terapeuta sepa de que sesion se trata, y el nombre de un menor no viaja por
-- WhatsApp.

-- Como aparece cada persona en el titulo de la agenda, ademas de su nombre de
-- pila ("Mavi" es Maria Virginia). El titulo es "Nino - Terapeuta".
alter table public.users add column if not exists alias_agenda text[] not null default '{}';
comment on column public.users.alias_agenda is
  'Apodos con los que aparece en los titulos del calendario del centro, en minusculas y sin tildes.';

update public.users set alias_agenda = array['mavi']
 where name ilike 'mar_a virginia%' and alias_agenda = '{}';

create table if not exists public.recordatorios (
  id             bigserial primary key,
  specialist_id  text not null references public.users(id) on delete cascade,
  evento_id      text not null,             -- id del evento de Google Calendar
  child_id       text references public.children(id) on delete set null,
  fecha          date not null,             -- dia de la sesion
  hora           text,                      -- "3:00 PM", para el mensaje
  nivel          smallint not null check (nivel between 1 and 3),
  canal          text not null check (canal in ('whatsapp', 'correo', 'llamada', 'direccion')),
  estado         text not null check (estado in ('enviado', 'fallido', 'omitido')),
  detalle        text,                      -- motivo del fallo u omision
  respondido_at  timestamptz,
  respuesta      text,
  created_at     timestamptz not null default now(),
  unique (specialist_id, evento_id, nivel, canal)
);
create index if not exists recordatorios_fecha_idx on public.recordatorios (fecha desc);

-- Configuracion del agente, editable desde el panel sin tocar codigo.
create table if not exists public.agente_config (
  clave       text primary key,
  valor       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  text references public.users(id) on delete set null
);

insert into public.agente_config (clave, valor) values ('recordatorios', jsonb_build_object(
  'activo', false,           -- arranca apagado: se enciende desde el panel tras revisar la primera pasada
  'dias', jsonb_build_array(0, 2, 4),
  'dias_atras', 14,          -- cuanto mira hacia atras en la agenda
  'desde', to_char(now() at time zone 'America/Panama', 'YYYY-MM-DD')
                             -- nada anterior al encendido: no se le reclaman meses de atraso a nadie
)) on conflict (clave) do nothing;

insert into public.permissions (key, grupo, descripcion)
values ('reminders:manage', 'Administración', 'Ver y configurar el agente de cumplimiento')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r, 'reminders:manage' from unnest(array['admin', 'clinical_director']) as r
on conflict do nothing;

-- Direccion lee y configura; la terapeuta ve sus propios recordatorios.
alter table public.recordatorios enable row level security;
drop policy if exists recordatorios_leer on public.recordatorios;
create policy recordatorios_leer on public.recordatorios for select to authenticated
  using (public.has_perm('reminders:manage') or specialist_id = (select public.app_user_id()));

alter table public.agente_config enable row level security;
drop policy if exists agente_config_leer on public.agente_config;
create policy agente_config_leer on public.agente_config for select to authenticated
  using (public.has_perm('reminders:manage') or public.has_perm('opportunity:manage') or public.has_perm('content:manage'));
drop policy if exists agente_config_editar on public.agente_config;
create policy agente_config_editar on public.agente_config for update to authenticated
  using (public.has_perm('reminders:manage')) with check (public.has_perm('reminders:manage'));
