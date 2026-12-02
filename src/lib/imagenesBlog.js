// Biblioteca de imágenes del blog. Funciones puras (nombre, tamaño, fragmento
// HTML) arriba, con pruebas; el trabajo con el navegador y Storage, abajo.
//
// Cada imagen se reduce y se vuelve a codificar en el navegador antes de subir:
// pesa menos y se pierden los metadatos (ubicación GPS, cámara) que traen las
// fotos del celular.

import { supabase } from "../supabase.js";

export const BUCKET = "blog-imagenes";
export const LADO_MAXIMO = 1600;
export const MAX_ORIGINAL = 25 * 1024 * 1024; // lo que se acepta antes de reducir

// "Foto Niños jugando.JPG" → "20261202-foto-ninos-jugando.webp"
export function nombreSeguro(original, extension, ahora = new Date()) {
  const base = String(original || "imagen")
    .replace(/\.[^.]+$/, "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60) || "imagen";
  const fecha = ahora.toISOString().slice(0, 10).replace(/-/g, "");
  return `${fecha}-${base}.${extension}`;
}

// Mantiene la proporción y no agranda nunca.
export function dimensionesFinales(ancho, alto, maximo = LADO_MAXIMO) {
  const mayor = Math.max(ancho, alto);
  if (!mayor || mayor <= maximo) return { ancho, alto };
  const f = maximo / mayor;
  return { ancho: Math.round(ancho * f), alto: Math.round(alto * f) };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// El bloque que se pega en es.html / en.html del artículo.
export function fragmentoHtml({ url, alt, pie }) {
  const figcaption = pie?.trim() ? `\n  <figcaption>${esc(pie.trim())}</figcaption>` : "";
  return `<figure>\n  <img src="${esc(url)}" alt="${esc(alt.trim())}" loading="lazy" decoding="async">${figcaption}\n</figure>`;
}

export const urlPublica = (nombre) => supabase.storage.from(BUCKET).getPublicUrl(nombre).data.publicUrl;

async function comprimir(archivo) {
  const mapa = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const { ancho, alto } = dimensionesFinales(mapa.width, mapa.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho; lienzo.height = alto;
  const ctx = lienzo.getContext("2d");
  const aBlob = (tipo, calidad) => new Promise((ok) => lienzo.toBlob(ok, tipo, calidad));
  ctx.drawImage(mapa, 0, 0, ancho, alto);
  let blob = await aBlob("image/webp", 0.82);
  if (!blob || blob.type !== "image/webp") {
    // Safari antiguo no codifica WebP: JPEG con fondo blanco (sin transparencia).
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, ancho, alto); ctx.drawImage(mapa, 0, 0, ancho, alto);
    blob = await aBlob("image/jpeg", 0.85);
  }
  mapa.close?.();
  if (!blob) throw new Error("No se pudo preparar la imagen.");
  return { blob, extension: blob.type === "image/webp" ? "webp" : "jpg", ancho, alto };
}

export async function subirImagen(archivo) {
  if (!archivo.type.startsWith("image/")) throw new Error(`«${archivo.name}» no es una imagen.`);
  if (archivo.size > MAX_ORIGINAL) throw new Error(`«${archivo.name}» pesa demasiado (máximo 25 MB).`);
  const { blob, extension, ancho, alto } = await comprimir(archivo);
  const nombre = nombreSeguro(archivo.name, extension);
  const { error } = await supabase.storage.from(BUCKET).upload(nombre, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(error.message?.includes("already exists") ? `«${nombre}» ya existe. Cambia el nombre del archivo.` : error.message);
  return { nombre, url: urlPublica(nombre), ancho, alto, bytes: blob.size };
}

export async function listarImagenes() {
  const { data, error } = await supabase.storage.from(BUCKET).list("", { limit: 500, sortBy: { column: "created_at", order: "desc" } });
  if (error) throw new Error(error.message);
  return (data || []).filter((o) => o.id).map((o) => ({
    nombre: o.name, url: urlPublica(o.name), bytes: o.metadata?.size ?? null, creada: o.created_at,
  }));
}

export async function borrarImagen(nombre) {
  const { error } = await supabase.storage.from(BUCKET).remove([nombre]);
  if (error) throw new Error(error.message);
}
