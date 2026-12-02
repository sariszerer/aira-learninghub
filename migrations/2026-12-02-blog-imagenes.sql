-- Biblioteca de imagenes del blog (airalearninghub.com/blog).
--
-- Un bucket PUBLICO de Storage: las imagenes se ven en el sitio sin sesion. Subir,
-- listar y borrar exige el permiso content:manage (el mismo del panel Contenido).
-- Solo imagenes, maximo 5 MB. No se admite SVG: puede llevar scripts.
-- Las fotos de ninos solo se suben con autorizacion de la familia (lo recuerda la pantalla).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog-imagenes', 'blog-imagenes', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists blog_imagenes_leer on storage.objects;
create policy blog_imagenes_leer on storage.objects for select to authenticated
  using (bucket_id = 'blog-imagenes' and public.has_perm('content:manage'));

drop policy if exists blog_imagenes_subir on storage.objects;
create policy blog_imagenes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'blog-imagenes' and public.has_perm('content:manage'));

drop policy if exists blog_imagenes_borrar on storage.objects;
create policy blog_imagenes_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'blog-imagenes' and public.has_perm('content:manage'));
