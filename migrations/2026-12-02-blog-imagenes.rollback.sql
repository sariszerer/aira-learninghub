drop policy if exists blog_imagenes_leer on storage.objects;
drop policy if exists blog_imagenes_subir on storage.objects;
drop policy if exists blog_imagenes_borrar on storage.objects;
-- El bucket no se borra por SQL (Supabase lo impide si tiene archivos). Para quitarlo:
-- vaciarlo desde la pantalla "Imagenes del blog" o con la API de Storage, y luego
-- DELETE /storage/v1/bucket/blog-imagenes. Mientras exista sin politicas, solo se
-- pueden ver por su URL publica; nadie puede subir ni borrar.
