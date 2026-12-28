-- 2026-12-28 — Planilla quincenal de terapeutas.
--
-- El pago es un porcentaje de cada sesion cobrada y cada evaluacion completa.
-- El calculo vive en src/lib/planilla.js; la base guarda solo las decisiones de
-- administracion (tarifas, que se cobro) y lo ya pagado.
--
-- No toca ninguna tabla existente, a proposito: lo que decide dinero va aparte
-- porque una terapeuta puede editar pacientes y sesiones, y no debe poder
-- cambiar su tarifa ni marcarse sesiones como cobradas. Todo lo de aqui lo
-- escribe solo quien tiene planilla:manage.
--
-- Orden de despliegue: base primero, cliente despues.
-- Rollback: 2026-12-28-planilla.rollback.sql

begin;

insert into public.permissions (key, grupo, descripcion)
values ('planilla:manage', 'Administración', 'Ver y cerrar la planilla de pagos')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
values ('admin', 'planilla:manage')
on conflict do nothing;

-- Una sola fila. Sin ella la aplicacion usa sus valores por defecto.
create table if not exists public.planilla_config (
  id          text primary key default 'actual' check (id = 'actual'),
  valor       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- Quien cobra por sesion y con que porcentaje. Sin fila: entra si su rol es
-- especialista, al porcentaje general.
create table if not exists public.planilla_personas (
  user_id     text primary key references public.users(id) on delete cascade,
  en_planilla boolean not null default true,
  porcentaje  numeric(5,2) check (porcentaje between 0 and 100)
);

-- Ninos que pagan sesion individual. Sin fila: paquete.
create table if not exists public.planilla_ninos (
  child_id    text primary key references public.children(id) on delete cascade,
  tipo_cobro  text not null check (tipo_cobro in ('paquete', 'individual'))
);

-- Lo que administracion decide sobre una sesion o evaluacion concreta.
-- ref = 'sesion:<id>' | 'evaluacion:<id>'.
create table if not exists public.planilla_cobros (
  ref           text primary key,
  specialist_id text not null,
  cobrada       boolean not null default false,
  excluida      boolean not null default false,
  tipo_cobro    text check (tipo_cobro in ('paquete', 'individual')),
  updated_at    timestamptz not null default now()
);

create table if not exists public.planillas (
  id          text primary key default gen_random_uuid()::text,
  desde       date not null,
  hasta       date not null,
  total       numeric(12,2) not null,
  cerrada_en  timestamptz not null default now(),
  cerrada_por text references public.users(id) on delete set null
);

-- La foto de lo pagado. Sin claves hacia sesiones ni pacientes: borrar un
-- expediente no puede borrar el historial de pagos.
create table if not exists public.planilla_lineas (
  ref           text primary key,          -- unica: nada se paga dos veces
  planilla_id   text not null references public.planillas(id) on delete cascade,
  specialist_id text not null,
  tipo          text not null check (tipo in ('sesion', 'evaluacion')),
  child_id      text,
  fecha         date not null,
  concepto      text not null,
  base          numeric(10,2) not null,
  porcentaje    numeric(5,2) not null,
  monto         numeric(10,2) not null
);
create index if not exists planilla_lineas_persona_idx on public.planilla_lineas (specialist_id, fecha);

------------------------------------------------------------------------------
-- RLS: cada quien lee lo suyo; escribe solo administracion.
------------------------------------------------------------------------------
alter table public.planilla_config   enable row level security;
alter table public.planilla_personas enable row level security;
alter table public.planilla_ninos    enable row level security;
alter table public.planilla_cobros   enable row level security;
alter table public.planillas         enable row level security;
alter table public.planilla_lineas   enable row level security;

-- Las tarifas y el tipo de cobro del nino los necesita la terapeuta para ver
-- cuanto le toca.
create policy planilla_config_leer on public.planilla_config for select to authenticated
  using (public.has_perm('session:create') or public.has_perm('planilla:manage'));
create policy planilla_ninos_leer on public.planilla_ninos for select to authenticated
  using (public.has_perm('planilla:manage') or public.can_see_child(child_id));

create policy planilla_personas_leer on public.planilla_personas for select to authenticated
  using (public.has_perm('planilla:manage') or user_id = (select public.app_user_id()));
create policy planilla_cobros_leer on public.planilla_cobros for select to authenticated
  using (public.has_perm('planilla:manage') or specialist_id = (select public.app_user_id()));
create policy planilla_lineas_leer on public.planilla_lineas for select to authenticated
  using (public.has_perm('planilla:manage') or specialist_id = (select public.app_user_id()));
-- La cabecera lleva el total de todo el equipo: solo administracion.
create policy planillas_leer on public.planillas for select to authenticated
  using (public.has_perm('planilla:manage'));

do $$
declare t text;
begin
  foreach t in array array['planilla_config','planilla_personas','planilla_ninos',
                           'planilla_cobros','planillas','planilla_lineas'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_perm(''planilla:manage''))', t || '_crear', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_perm(''planilla:manage'')) with check (public.has_perm(''planilla:manage''))', t || '_editar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_perm(''planilla:manage''))', t || '_borrar', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Cerrar es todo o nada: cabecera y lineas en una sola transaccion. Con
-- security invoker, RLS sigue mandando.
create or replace function public.cerrar_planilla(p_desde date, p_hasta date, p_lineas jsonb)
returns text
language plpgsql security invoker set search_path to 'public'
as $$
declare
  nueva text;
begin
  if not public.has_perm('planilla:manage') then
    raise exception 'No tienes permiso para cerrar la planilla';
  end if;
  if coalesce(jsonb_array_length(p_lineas), 0) = 0 then
    raise exception 'No hay nada que pagar';
  end if;

  insert into public.planillas (desde, hasta, total, cerrada_por)
  select p_desde, p_hasta, sum((l->>'monto')::numeric), public.app_user_id()
  from jsonb_array_elements(p_lineas) as l
  returning id into nueva;

  insert into public.planilla_lineas
    (ref, planilla_id, specialist_id, tipo, child_id, fecha, concepto, base, porcentaje, monto)
  select l.ref, nueva, l.specialist_id, l.tipo, l.child_id, l.fecha, l.concepto, l.base, l.porcentaje, l.monto
  from jsonb_to_recordset(p_lineas) as l(
    ref text, specialist_id text, tipo text, child_id text, fecha date,
    concepto text, base numeric, porcentaje numeric, monto numeric);

  return nueva;
end $$;

revoke all on function public.cerrar_planilla(date, date, jsonb) from public, anon;
grant execute on function public.cerrar_planilla(date, date, jsonb) to authenticated;

commit;
