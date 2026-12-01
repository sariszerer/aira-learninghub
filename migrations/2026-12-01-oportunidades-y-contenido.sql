-- Dos agentes de direccion: oportunidades de relaciones publicas y contenido
-- educativo (Good Inside y Conscious Discipline, adaptado a la voz de AIRA).
-- Ninguno toca datos de pacientes.

-- ── Oportunidades de RR. PP. ──────────────────────────────────────────────
-- El agente propone; direccion aprueba o descarta una por una y despues sigue
-- las aprobadas hasta cerrarlas (lograda / perdida).
create table if not exists public.oportunidades (
  id               uuid primary key default gen_random_uuid(),
  titulo           text not null,
  tipo             text not null default 'otro',   -- medio | evento | premio | alianza | podcast | convocatoria | otro
  organizacion     text,
  descripcion      text,
  por_que          text,              -- por que le conviene a AIRA
  accion_sugerida  text,              -- primer paso concreto
  enlace           text,
  fecha_limite     date,
  estado           text not null default 'propuesta'
                   check (estado in ('propuesta', 'aprobada', 'descartada', 'en_curso', 'lograda', 'perdida')),
  notas            text,
  seguimiento      jsonb not null default '[]',    -- [{ fecha, texto, por }]
  origen           text not null default 'agente', -- agente | manual
  decidido_por     text references public.users(id) on delete set null,
  decidido_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists oportunidades_estado_idx on public.oportunidades (estado, created_at desc);

alter table public.oportunidades enable row level security;
drop policy if exists oportunidades_todo on public.oportunidades;
create policy oportunidades_todo on public.oportunidades for all to authenticated
  using (public.has_perm('opportunity:manage')) with check (public.has_perm('opportunity:manage'));

-- ── Contenido educativo ───────────────────────────────────────────────────
-- Material de lectura (paginas publicas o texto que direccion pega de su
-- membresia) analizado y adaptado al espanol con el estilo de AIRA. Es para
-- uso interno y para escribir material propio: la adaptacion parafrasea y
-- cita la fuente, no traduce el original para publicarlo.
create table if not exists public.contenidos (
  id            uuid primary key default gen_random_uuid(),
  titulo        text,
  modo          text not null check (modo in ('url', 'texto', 'tema')),
  fuente_url    text,
  fuente_texto  text,
  tema          text,
  resumen       text,
  ideas         jsonb not null default '[]',      -- ideas clave
  adaptacion    text,                              -- texto en la voz de AIRA
  conexion_cd   text,                              -- como se conecta con Conscious Discipline
  fuentes       jsonb not null default '[]',      -- [{ titulo, url }]
  estado        text not null default 'procesando'
                check (estado in ('procesando', 'listo', 'error', 'aprobado', 'archivado')),
  error         text,
  created_by    text references public.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists contenidos_creado_idx on public.contenidos (created_at desc);

alter table public.contenidos enable row level security;
drop policy if exists contenidos_todo on public.contenidos;
create policy contenidos_todo on public.contenidos for all to authenticated
  using (public.has_perm('content:manage')) with check (public.has_perm('content:manage'));

-- La guia de estilo de AIRA para el agente de contenido, editable desde el panel.
insert into public.agente_config (clave, valor) values ('contenido_estilo', jsonb_build_object('texto',
'Escribe como AIRA Learning Hub, el centro de Sarita Szerer en Ciudad de Panamá. Español neutro de Panamá, de "tú", cálido y directo. Frases cortas. Nada de jerga clínica sin explicarla. Parte siempre de la conexión antes que de la corrección: el adulto primero se regula a sí mismo y después ayuda al niño. Usa el lenguaje de Conscious Discipline (estados del cerebro: seguro, conectado, resolutivo; las siete habilidades: compostura, estímulo, asertividad, opciones, empatía, intención positiva y consecuencias) cuando ayude, sin forzarlo. Termina con algo concreto que la familia pueda probar hoy.'
)) on conflict (clave) do nothing;

drop policy if exists agente_config_editar_estilo on public.agente_config;
create policy agente_config_editar_estilo on public.agente_config for update to authenticated
  using (clave = 'contenido_estilo' and public.has_perm('content:manage'))
  with check (clave = 'contenido_estilo' and public.has_perm('content:manage'));

insert into public.permissions (key, grupo, descripcion) values
  ('opportunity:manage', 'Administración', 'Ver y decidir oportunidades de relaciones públicas'),
  ('content:manage',     'Administración', 'Usar el agente de contenido educativo')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key) values
  ('admin', 'opportunity:manage'),
  ('admin', 'content:manage'),
  ('clinical_director', 'content:manage')
on conflict do nothing;
