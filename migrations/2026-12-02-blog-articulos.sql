-- Articulos del blog publico (airalearninghub.com/blog), escritos desde Aira.
--
-- El sitio es estatico: al publicar, Aira avisa a Vercel (Deploy Hook, funcion
-- blog-publicar) y el sitio se reconstruye leyendo de esta tabla SOLO las filas
-- con estado = 'publicado'. Los borradores nunca salen de la base: la politica
-- publica no los deja ver.
--
-- Un articulo existe en un idioma solo si ese idioma esta completo (titulo, slug,
-- descripcion y cuerpo). El cuerpo se escribe en Markdown.

create table if not exists public.blog_articulos (
  id              uuid primary key default gen_random_uuid(),
  slug_es         text not null unique check (slug_es ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  slug_en         text unique check (slug_en is null or slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titulo_es       text not null,
  titulo_en       text,
  descripcion_es  text,
  descripcion_en  text,
  categoria_es    text,
  categoria_en    text,
  edad_es         text,
  edad_en         text,
  icono           text not null default '📝',
  minutos         integer check (minutos is null or minutos between 1 and 120),
  cuerpo_es       text not null default '',
  cuerpo_en       text not null default '',
  cta_es          text,
  cta_en          text,
  imagen_url      text check (imagen_url is null or imagen_url ~ '^https://'),
  imagen_alt_es   text,
  imagen_alt_en   text,
  autor           text not null default 'Aira Learning Hub',
  revisado_por    text,                       -- firma clinica: nombre y cargo
  estado          text not null default 'borrador' check (estado in ('borrador', 'publicado')),
  publicado       date,                       -- primera publicacion
  modificado      date,                       -- ultima vez que se publico un cambio
  created_by      text references public.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists blog_articulos_estado_idx on public.blog_articulos (estado, publicado desc);

alter table public.blog_articulos enable row level security;

-- Cualquiera ve lo publicado; quien tiene content:manage ve y edita todo.
drop policy if exists blog_articulos_publicos on public.blog_articulos;
create policy blog_articulos_publicos on public.blog_articulos for select to anon, authenticated
  using (estado = 'publicado');
drop policy if exists blog_articulos_gestion on public.blog_articulos;
create policy blog_articulos_gestion on public.blog_articulos for all to authenticated
  using (public.has_perm('content:manage')) with check (public.has_perm('content:manage'));

-- Sin sesion solo se leen las columnas que el sitio necesita (no quien lo creo).
revoke all on public.blog_articulos from anon, authenticated;
grant select (id, slug_es, slug_en, titulo_es, titulo_en, descripcion_es, descripcion_en, categoria_es, categoria_en,
              edad_es, edad_en, icono, minutos, cuerpo_es, cuerpo_en, cta_es, cta_en, imagen_url, imagen_alt_es,
              imagen_alt_en, autor, revisado_por, estado, publicado, modificado)
  on public.blog_articulos to anon;
grant select, insert, update, delete on public.blog_articulos to authenticated;
