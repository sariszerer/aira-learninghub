-- Sugerencias clinicas de IA a partir de lo registrado en sesiones.
--
-- La IA PROPONE, el equipo DECIDE: cada sugerencia nace 'pendiente' y solo
-- entra al plan cuando una persona con objective:create pulsa "Incluir", que la
-- convierte en un objetivo normal del nino. Descartar tambien queda registrado:
-- la siguiente pasada no vuelve a proponer lo mismo.
--
-- A la IA no se le manda el nombre del nino ni de su familia (la Edge Function
-- `sugerencias` los sustituye en el texto antes de enviar), ni su fecha de
-- nacimiento: solo la edad.

create table if not exists public.sugerencias_clinicas (
  id            uuid primary key default gen_random_uuid(),
  child_id      text not null references public.children(id) on delete cascade,
  tipo          text not null,      -- objetivo | estrategia | familia | evaluacion | derivacion
  area          text,
  titulo        text not null,
  detalle       text not null,
  fundamento    text,               -- en que sesiones se apoya
  prioridad     text not null default 'media' check (prioridad in ('alta', 'media', 'baja')),
  estado        text not null default 'pendiente' check (estado in ('pendiente', 'incluida', 'descartada')),
  objective_id  text references public.objectives(id) on delete set null,
  generado_por  text references public.users(id) on delete set null,
  decidido_por  text references public.users(id) on delete set null,
  decidido_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists sugerencias_child_idx on public.sugerencias_clinicas (child_id, created_at desc);
create index if not exists sugerencias_pendientes_idx on public.sugerencias_clinicas (estado) where estado = 'pendiente';

alter table public.sugerencias_clinicas enable row level security;

-- Las ve quien ve los objetivos de ese nino.
drop policy if exists sugerencias_leer on public.sugerencias_clinicas;
create policy sugerencias_leer on public.sugerencias_clinicas for select to authenticated
  using (public.has_perm('objective:view') and public.can_see_child(child_id));

-- Decide (incluir / descartar) quien puede crear objetivos para ese nino.
-- Las crea solo la funcion (service_role): no hay politica de insert.
drop policy if exists sugerencias_decidir on public.sugerencias_clinicas;
create policy sugerencias_decidir on public.sugerencias_clinicas for update to authenticated
  using (public.has_perm('objective:create') and public.can_see_child(child_id))
  with check (public.has_perm('objective:create') and public.can_see_child(child_id));

-- Generar cuesta dinero y manda texto clinico a un tercero: permiso propio.
insert into public.permissions (key, grupo, descripcion)
values ('suggestion:generate', 'Clínico', 'Pedir sugerencias clínicas a la IA')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r, 'suggestion:generate' from unnest(array['admin', 'clinical_director', 'specialist']) as r
on conflict do nothing;
