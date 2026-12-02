// Artículos del blog público: datos y reglas. Las funciones puras (slug,
// validación, estado vacío) van arriba, con pruebas; la base, abajo.
//
// Un artículo existe en un idioma solo si ese idioma está completo. Español es
// obligatorio; inglés es todo o nada: si se escribe algo en inglés, se pide lo
// demás, porque una página a medias en inglés es peor que ninguna.

import { supabase } from "../supabase.js";
import { invocar } from "./funciones.js";
import { contarPalabras } from "./blogMarkdown.js";

export const DESC_MIN = 50;
export const DESC_MAX = 160;
export const CAMPOS_IDIOMA = ["titulo", "slug", "descripcion", "cuerpo"];

export const articuloVacio = () => ({
  slug_es: "", slug_en: "", titulo_es: "", titulo_en: "", descripcion_es: "", descripcion_en: "",
  categoria_es: "", categoria_en: "", edad_es: "", edad_en: "", icono: "📝", minutos: "",
  cuerpo_es: "", cuerpo_en: "", cta_es: "", cta_en: "", imagen_url: "", imagen_alt_es: "", imagen_alt_en: "",
  autor: "Aira Learning Hub", revisado_por: "", estado: "borrador", publicado: null, modificado: null,
});

// "El poder del «sí, te entiendo»" → "el-poder-del-si-te-entiendo"
export function slugDe(texto) {
  return String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}
export const slugValido = (s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s ?? "");

export const minutosDe = (cuerpo) => Math.max(1, Math.round(contarPalabras(cuerpo) / 200));

const lleno = (v) => String(v ?? "").trim().length > 0;
export const tieneIngles = (a) => CAMPOS_IDIOMA.some((c) => lleno(a[`${c}_en`]));

// Errores por campo ({} si todo está bien). Se llama al publicar, no al guardar
// un borrador: un borrador puede estar a medias.
export function validarParaPublicar(a) {
  const e = {};
  const idioma = (l, nombre) => {
    if (!lleno(a[`titulo_${l}`])) e[`titulo_${l}`] = `Falta el título en ${nombre}.`;
    if (!lleno(a[`slug_${l}`])) e[`slug_${l}`] = `Falta la dirección (slug) en ${nombre}.`;
    else if (!slugValido(a[`slug_${l}`])) e[`slug_${l}`] = "Solo minúsculas, números y guiones.";
    const d = String(a[`descripcion_${l}`] ?? "").trim().length;
    if (d < DESC_MIN || d > DESC_MAX) e[`descripcion_${l}`] = `La descripción sale en Google: ${DESC_MIN} a ${DESC_MAX} caracteres (tiene ${d}).`;
    if (String(a[`cuerpo_${l}`] ?? "").trim().length < 200) e[`cuerpo_${l}`] = `El texto en ${nombre} es muy corto (mínimo 200 caracteres).`;
    if (!lleno(a[`categoria_${l}`])) e[`categoria_${l}`] = `Falta la categoría en ${nombre}.`;
  };
  idioma("es", "español");
  if (tieneIngles(a)) idioma("en", "inglés");
  if (lleno(a.imagen_url)) {
    if (!/^https:\/\//.test(a.imagen_url.trim())) e.imagen_url = "La portada debe ser un enlace https.";
    if (!lleno(a.imagen_alt_es)) e.imagen_alt_es = "Describe la portada en español (la leen Google y los lectores de pantalla).";
    if (tieneIngles(a) && !lleno(a.imagen_alt_en)) e.imagen_alt_en = "Describe la portada en inglés.";
  }
  return e;
}

const vacioANull = (v) => (typeof v === "string" && v.trim() === "" ? null : v);
// Lo que se manda a la base: textos vacíos como NULL (slug_en vacío no debe chocar con otro vacío).
export function filaParaGuardar(a) {
  const f = { ...a };
  for (const k of ["slug_en", "titulo_en", "descripcion_en", "categoria_es", "categoria_en", "edad_es", "edad_en", "cta_es", "cta_en", "imagen_url", "imagen_alt_es", "imagen_alt_en", "revisado_por"]) f[k] = vacioANull(f[k]);
  f.minutos = f.minutos === "" || f.minutos == null ? null : Number(f.minutos);
  f.updated_at = new Date().toISOString();
  delete f.id; delete f.created_at; delete f.created_by;
  return f;
}

// ── Base ─────────────────────────────────────────────────────────────────
const comprobar = ({ data, error }) => {
  if (error) throw new Error(error.code === "23505" ? "Ya existe otro artículo con esa dirección (slug). Cambia la dirección." : error.message);
  return data;
};

export const listarArticulos = async () =>
  comprobar(await supabase.from("blog_articulos")
    .select("id,slug_es,titulo_es,estado,publicado,modificado,updated_at,imagen_url,cuerpo_en")
    .order("updated_at", { ascending: false }));

export const leerArticulo = async (id) =>
  comprobar(await supabase.from("blog_articulos").select("*").eq("id", id).single());

export async function guardarArticulo(a, userId) {
  const fila = filaParaGuardar(a);
  if (a.id) return comprobar(await supabase.from("blog_articulos").update(fila).eq("id", a.id).select("*").single());
  return comprobar(await supabase.from("blog_articulos").insert({ ...fila, created_by: userId }).select("*").single());
}

export const eliminarArticulo = async (id) => comprobar(await supabase.from("blog_articulos").delete().eq("id", id));

// Avisa a Vercel para que reconstruya el sitio. Devuelve { configurado }.
export const publicarSitio = () => invocar("blog-publicar", {});

export const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Panama" });
export const urlPublica = (a, lang = "es") =>
  lang === "es" ? `https://airalearninghub.com/blog/${a.slug_es}/` : `https://airalearninghub.com/en/blog/${a.slug_en}/`;
