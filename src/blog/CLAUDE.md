# src/blog/

Herramientas de AIRA para el blog público (airalearninghub.com/blog, repo aira-sitio-web).

- `ImagenesBlog.jsx` — `/imagenes` (menú «Imágenes»), permiso `content:manage`. Sube fotos al bucket público `blog-imagenes` de Storage y da, por cada una, el enlace y el bloque Markdown listo (con descripción obligatoria). Avisa que las imágenes son públicas y que las fotos de niños requieren autorización de la familia.

Lógica pura y Storage en `src/lib/imagenesBlog.js` (nombre seguro, tamaño máximo 1600 px, fragmento Markdown; se reduce y recodifica en el navegador, así se pierden los datos de ubicación). Migración: `migrations/2026-12-02-blog-imagenes.sql`.


- `ArticulosBlog.jsx` — `/blog`. Lista de artículos (borrador o publicado) y «Nuevo artículo».
- `EditorArticulo.jsx` — `/blog/nuevo` y `/blog/:id`. Una pestaña por idioma, texto en Markdown con botones y vista previa, imagen desde la biblioteca, portada, firma clínica. «Publicar» valida, guarda con estado `publicado` y llama a la función `blog-publicar`, que avisa a Vercel (Deploy Hook) para reconstruir el sitio. Inglés es opcional pero todo o nada.

Datos y reglas en `src/lib/blogArticulos.js` (slug, validación, base) y la vista previa en `src/lib/blogMarkdown.js`, que repite las reglas de `aira-sitio-web/src/lib/markdown.ts`. Tabla `blog_articulos` (migración `2026-12-02-blog-articulos.sql`): el público solo lee las filas publicadas. Función `supabase/functions/blog-publicar` con el secreto `SITIO_DEPLOY_HOOK` (Deploy Hook de Vercel, solo construye la rama main de aira-sitio-web).
- `SelectorImagen.jsx` — subir una imagen o elegir una ya subida. Lo usan el botón «Imagen» del texto (pide descripción) y la portada del editor.
