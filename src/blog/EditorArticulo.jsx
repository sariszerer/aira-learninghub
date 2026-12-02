import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Save, Send, EyeOff, Trash2, Image as Icono, ExternalLink } from "lucide-react";
import { T, inputStyle } from "../theme.js";
import { Btn, Card, Tabs } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useAuthStore } from "../store/authStore.js";
import { Aviso } from "../agentes/piezas.jsx";
import { markdownAHtml } from "../lib/blogMarkdown.js";
import {
  DESC_MAX, DESC_MIN, articuloVacio, eliminarArticulo, guardarArticulo, hoy, leerArticulo, minutosDe, publicarSitio,
  slugDe, tieneIngles, urlPublica, validarParaPublicar,
} from "../lib/blogArticulos.js";
import { listarImagenes } from "../lib/imagenesBlog.js";

// Editor de un artículo del blog. Cada idioma tiene su pestaña; el texto se
// escribe en Markdown (con botones para lo común) y la vista previa usa las
// mismas reglas que el sitio. Publicar guarda y avisa a GitHub para que
// reconstruya el sitio; un borrador nunca sale de la base.

const ESTILO_PREVIA = `
.previa-blog h3 { font-size: 19px; margin: 24px 0 8px; color: ${T.ink}; }
.previa-blog p, .previa-blog li { font-size: 15px; line-height: 1.7; color: ${T.ink}; }
.previa-blog p { margin: 0 0 14px; }
.previa-blog ul, .previa-blog ol { padding-left: 22px; margin: 0 0 14px; }
.previa-blog .callout { background: ${T.brandTint}; border-left: 3px solid ${T.brand}; border-radius: 0 10px 10px 0; padding: 12px 16px; margin: 16px 0; font-size: 14px; }
.previa-blog .callout strong { display: block; font-size: 11.5px; letter-spacing: .06em; text-transform: uppercase; color: ${T.brandDeep}; }
.previa-blog .source-note { font-size: 12.5px; color: ${T.inkSoft}; font-style: italic; border-top: 1px solid ${T.border}; padding-top: 12px; margin-top: 24px; }
.previa-blog figure { margin: 18px 0; } .previa-blog img { max-width: 100%; border-radius: 10px; display: block; }
.previa-blog figcaption { font-size: 12.5px; color: ${T.inkSoft}; text-align: center; margin-top: 6px; }
`;

const BARRA = [
  ["Negrita", "**", "**", "texto"], ["Cursiva", "*", "*", "texto"], ["Título", "\n### ", "\n", "Título de la sección"],
  ["Lista", "\n- ", "\n", "elemento"], ["Numerada", "\n1. ", "\n", "elemento"],
  ["Recuadro", "\n> **Título del recuadro** ", "\n", "texto destacado"], ["Enlace", "[", "](https://)", "texto del enlace"],
  ["Fuentes", "\nFuentes: ", "\n", "Autor (año). Título."],
];

const Campo = ({ etiqueta, error, ayuda, children }) => (
  <label style={{ display: "block", marginBottom: 14 }}>
    <div style={{ fontSize: 12.5, fontWeight: 600, color: T.ink, marginBottom: 5 }}>{etiqueta}</div>
    {children}
    {ayuda && !error && <div style={{ fontSize: 12, color: T.inkSoft, marginTop: 4 }}>{ayuda}</div>}
    {error && <div style={{ fontSize: 12, color: T.apoyo, marginTop: 4 }}>{error}</div>}
  </label>
);

export default function EditorArticulo() {
  const { id } = useParams();
  const nuevo = !id || id === "nuevo";
  const esMovil = useEsMovil();
  const navegar = useNavigate();
  const userId = useAuthStore((s) => s.currentUser?.id);
  const [a, setA] = useState(articuloVacio());
  const [cargando, setCargando] = useState(!nuevo);
  const [lang, setLang] = useState("es");
  const [vista, setVista] = useState("escribir");
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [imagenes, setImagenes] = useState(null);   // null = panel cerrado
  const [altInsertar, setAltInsertar] = useState("");
  const [errorAlt, setErrorAlt] = useState(false);
  const area = useRef(null);

  useEffect(() => {
    if (nuevo) return;
    leerArticulo(id).then((x) => setA({ ...articuloVacio(), ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v ?? articuloVacio()[k] ?? ""])) }))
      .catch((e) => setError(e.message)).finally(() => setCargando(false));
  }, [id, nuevo]);

  const publicado = a.estado === "publicado";
  const poner = (campo, valor) => { setA((x) => ({ ...x, [campo]: valor })); if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined })); };
  const k = (campo) => `${campo}_${lang}`;

  // Al salir del título, si aún no hay dirección y no está publicado, se propone una.
  const proponerSlug = () => { if (!publicado && !a[k("slug")].trim()) poner(k("slug"), slugDe(a[k("titulo")])); };

  const envolver = (antes, despues, ejemplo) => {
    const t = area.current; if (!t) return;
    const { selectionStart: i, selectionEnd: f } = t;
    const sel = a[k("cuerpo")].slice(i, f) || ejemplo;
    poner(k("cuerpo"), a[k("cuerpo")].slice(0, i) + antes + sel + despues + a[k("cuerpo")].slice(f));
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(i + antes.length, i + antes.length + sel.length); });
  };

  const abrirImagenes = async () => {
    setError(null);
    try { setImagenes(await listarImagenes()); } catch (e) { setError(e.message); }
  };
  const insertarImagen = (img) => {
    if (!altInsertar.trim()) { setErrorAlt(true); return; }
    setErrorAlt(false);
    const t = area.current; const pos = t ? t.selectionStart : a[k("cuerpo")].length;
    const bloque = `\n\n![${altInsertar.trim().replace(/[\[\]]/g, "")}](${img.url})\n\n`;
    poner(k("cuerpo"), a[k("cuerpo")].slice(0, pos) + bloque + a[k("cuerpo")].slice(pos));
    setAltInsertar(""); setImagenes(null);
  };

  const guardar = async (cambios = {}) => {
    const siguiente = { ...a, ...cambios };
    if (!siguiente.titulo_es.trim()) { setErrores({ titulo_es: "Escribe al menos el título en español." }); throw new Error("sin título"); }
    if (!siguiente.slug_es.trim()) siguiente.slug_es = slugDe(siguiente.titulo_es);
    if (!siguiente.minutos) siguiente.minutos = "";
    const guardado = await guardarArticulo(siguiente, userId);
    setA((x) => ({ ...x, ...guardado, minutos: guardado.minutos ?? "" }));
    if (nuevo) navegar(`/blog/${guardado.id}`, { replace: true });
    return guardado;
  };

  const ejecutar = async (accion) => {
    setOcupado(true); setError(null); setAviso(null);
    try { await accion(); } catch (e) { if (e.message !== "sin título") setError(e.message); } finally { setOcupado(false); }
  };

  const avisarSitio = async (mensaje) => {
    const r = await publicarSitio();
    setAviso(r?.configurado === false
      ? `${mensaje} Falta conectar el aviso al sitio: hasta entonces el cambio no aparece en airalearninghub.com.`
      : `${mensaje} En unos 2 minutos se ve en airalearninghub.com.`);
  };

  const guardarBorrador = () => ejecutar(async () => { await guardar(); if (publicado) setAviso("Guardado. Para que el cambio salga en el sitio, pulsa «Publicar cambios»."); else setAviso("Borrador guardado."); });

  const publicar = () => ejecutar(async () => {
    const e = validarParaPublicar(a);
    setErrores(e);
    if (Object.keys(e).length) {
      const campo = Object.keys(e)[0];
      if (campo.endsWith("_en")) setLang("en"); else if (campo.endsWith("_es")) setLang("es");
      setError("Antes de publicar falta corregir lo marcado en rojo.");
      return;
    }
    const fecha = hoy();
    await guardar({ estado: "publicado", publicado: a.publicado || fecha, modificado: a.publicado ? fecha : null,
      minutos: a.minutos || minutosDe(a.cuerpo_es) });
    await avisarSitio(publicado ? "Cambios publicados." : "Artículo publicado.");
  });

  const despublicar = () => ejecutar(async () => {
    if (!window.confirm("¿Quitar este artículo del sitio? Vuelve a ser un borrador y su dirección deja de funcionar.")) return;
    await guardar({ estado: "borrador" });
    await avisarSitio("El artículo ya no está publicado.");
  });

  const eliminar = () => ejecutar(async () => {
    if (!window.confirm("¿Eliminar este artículo para siempre?")) return;
    await eliminarArticulo(a.id);
    if (publicado) await publicarSitio().catch(() => {});
    navegar("/blog");
  });

  if (cargando) return <><PageHeader titulo="Artículo" /><div style={{ padding: 28, color: T.inkSoft }}>Cargando…</div></>;
  const desc = a[k("descripcion")].trim().length;
  const aviso160 = desc > 0 && (desc < DESC_MIN || desc > DESC_MAX);

  return (
    <>
      <style>{ESTILO_PREVIA}</style>
      <PageHeader
        titulo={a.titulo_es || "Nuevo artículo"}
        subtitulo={publicado ? "Publicado en el sitio" : "Borrador: nadie lo ve fuera de Aira"}
        acciones={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Btn variant="secondary" icon={ArrowLeft} onClick={() => navegar("/blog")}>Artículos</Btn>
            <Btn variant="secondary" icon={Save} disabled={ocupado} onClick={guardarBorrador}>{publicado ? "Guardar sin publicar" : "Guardar borrador"}</Btn>
            <Btn icon={Send} disabled={ocupado} onClick={publicar}>{publicado ? "Publicar cambios" : "Publicar"}</Btn>
          </div>
        }
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 920 }}>
        {error && <Aviso tono="error">{error}</Aviso>}
        {aviso && <Aviso tono="ok">{aviso}</Aviso>}
        {publicado && a.slug_es && (
          <div style={{ fontSize: 12.5, marginBottom: 12 }}>
            <a href={urlPublica(a)} target="_blank" rel="noreferrer" style={{ color: T.brand }}>Ver en el sitio <ExternalLink size={12} style={{ verticalAlign: "-1px" }} /></a>
            {tieneIngles(a) && a.slug_en && <> · <a href={urlPublica(a, "en")} target="_blank" rel="noreferrer" style={{ color: T.brand }}>English</a></>}
          </div>
        )}

        <Tabs tabs={[{ id: "es", label: "Español" }, { id: "en", label: "English" }]} activo={lang} onCambiar={(l) => { setLang(l); setVista("escribir"); }} />
        {lang === "en" && !tieneIngles(a) && (
          <Aviso tono="ok">El inglés es opcional. Si no escribes nada aquí, el artículo sale solo en español. Si empiezas, se pide completarlo todo.</Aviso>
        )}

        <Card style={{ marginBottom: 16 }}>
          <Campo etiqueta="Título" error={errores[k("titulo")]}>
            <input style={{ ...inputStyle, width: "100%" }} value={a[k("titulo")]} onChange={(e) => poner(k("titulo"), e.target.value)} onBlur={proponerSlug} />
          </Campo>
          <Campo etiqueta="Dirección (slug)" error={errores[k("slug")]} ayuda={publicado ? "Ya está publicado: la dirección no se cambia para no romper enlaces." : "Cómo termina el enlace: minúsculas y guiones."}>
            <input style={{ ...inputStyle, width: "100%", background: publicado ? T.surfaceSunk : undefined }} readOnly={publicado} value={a[k("slug")]} onChange={(e) => poner(k("slug"), slugDe(e.target.value))} />
          </Campo>
          <Campo etiqueta={`Descripción para Google (${desc}/${DESC_MAX})`} error={errores[k("descripcion")]} ayuda={aviso160 ? `Debe tener entre ${DESC_MIN} y ${DESC_MAX} caracteres.` : "Una o dos frases que resumen el artículo. Sale bajo el título en Google."}>
            <textarea rows={2} style={{ ...inputStyle, width: "100%", resize: "vertical" }} value={a[k("descripcion")]} onChange={(e) => poner(k("descripcion"), e.target.value)} />
          </Campo>
          <div style={{ display: "grid", gridTemplateColumns: esMovil ? "1fr" : "1fr 1fr", gap: 12 }}>
            <Campo etiqueta="Categoría" error={errores[k("categoria")]} ayuda="Ej.: Crianza, Desarrollo, Emociones">
              <input style={{ ...inputStyle, width: "100%" }} value={a[k("categoria")]} onChange={(e) => poner(k("categoria"), e.target.value)} />
            </Campo>
            <Campo etiqueta="Edades (opcional)" ayuda="Ej.: 3–8 años">
              <input style={{ ...inputStyle, width: "100%" }} value={a[k("edad")]} onChange={(e) => poner(k("edad"), e.target.value)} />
            </Campo>
          </div>
        </Card>

        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            <div style={{ fontWeight: 700, color: T.ink }}>Texto</div>
            <Tabs tabs={[{ id: "escribir", label: "Escribir" }, { id: "previa", label: "Vista previa" }]} activo={vista} onCambiar={setVista} />
          </div>
          {vista === "escribir" ? (
            <>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                {BARRA.map(([n, antes, despues, ejemplo]) => (
                  <Btn key={n} size="sm" variant="secondary" onClick={() => envolver(antes, despues, ejemplo)}>{n}</Btn>
                ))}
                <Btn size="sm" variant="secondary" icon={Icono} onClick={imagenes ? () => setImagenes(null) : abrirImagenes}>Imagen</Btn>
              </div>
              {imagenes && (
                <div style={{ border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: 12, marginBottom: 10 }}>
                  <input style={{ ...inputStyle, width: "100%", marginBottom: 6, borderColor: errorAlt ? T.apoyo : undefined }} placeholder="Describe qué se ve en la foto (obligatorio)" value={altInsertar} onChange={(e) => { setAltInsertar(e.target.value); setErrorAlt(false); }} />
                  {errorAlt && <div style={{ fontSize: 12, color: T.apoyo, marginBottom: 6 }}>Escribe la descripción antes de elegir la foto.</div>}
                  {imagenes.length === 0 && <div style={{ fontSize: 13, color: T.inkSoft }}>No hay fotos. Súbelas en «Imágenes del blog».</div>}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 8 }}>
                    {imagenes.map((img) => (
                      <div key={img.nombre} style={{ display: "grid", gap: 4 }}>
                        <img src={img.url} alt="" onClick={() => insertarImagen(img)} style={{ width: "100%", height: 80, objectFit: "cover", borderRadius: 6, cursor: "pointer" }} />
                        <button type="button" onClick={() => { poner("imagen_url", img.url); setImagenes(null); }} style={{ fontSize: 11, border: "none", background: "none", color: T.brand, cursor: "pointer", padding: 0 }}>Usar de portada</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <textarea ref={area} rows={22} style={{ ...inputStyle, width: "100%", resize: "vertical", lineHeight: 1.6, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 13.5 }} value={a[k("cuerpo")]} onChange={(e) => poner(k("cuerpo"), e.target.value)} />
              {errores[k("cuerpo")] && <div style={{ fontSize: 12, color: T.apoyo, marginTop: 4 }}>{errores[k("cuerpo")]}</div>}
              <div style={{ fontSize: 12, color: T.inkSoft, marginTop: 6 }}>Línea en blanco entre párrafos. Los botones agregan el formato; «Vista previa» muestra cómo se verá en el sitio.</div>
            </>
          ) : (
            <div className="previa-blog" style={{ minHeight: 200 }} dangerouslySetInnerHTML={{ __html: markdownAHtml(a[k("cuerpo")]) || `<p style="color:${T.inkSoft}">Todavía no hay texto.</p>` }} />
          )}
        </Card>

        <Card style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, color: T.ink, marginBottom: 10 }}>Para los dos idiomas</div>
          <Campo etiqueta="Portada (opcional)" error={errores.imagen_url} ayuda="Enlace de una foto de «Imágenes del blog». Sale en la tarjeta, arriba del artículo y al compartir.">
            <input style={{ ...inputStyle, width: "100%" }} placeholder="https://…" value={a.imagen_url} onChange={(e) => poner("imagen_url", e.target.value)} />
          </Campo>
          {a.imagen_url && (
            <>
              <img src={a.imagen_url} alt="" style={{ width: 220, height: 124, objectFit: "cover", borderRadius: 8, marginBottom: 10, display: "block" }} />
              <Campo etiqueta="Descripción de la portada (español)" error={errores.imagen_alt_es}>
                <input style={{ ...inputStyle, width: "100%" }} value={a.imagen_alt_es} onChange={(e) => poner("imagen_alt_es", e.target.value)} />
              </Campo>
              <Campo etiqueta="Descripción de la portada (inglés, si hay versión en inglés)" error={errores.imagen_alt_en}>
                <input style={{ ...inputStyle, width: "100%" }} value={a.imagen_alt_en} onChange={(e) => poner("imagen_alt_en", e.target.value)} />
              </Campo>
            </>
          )}
          <div style={{ display: "grid", gridTemplateColumns: esMovil ? "1fr" : "1fr 1fr", gap: 12 }}>
            <Campo etiqueta="Autor" ayuda="Aparece como «Por …»."><input style={{ ...inputStyle, width: "100%" }} value={a.autor} onChange={(e) => poner("autor", e.target.value)} /></Campo>
            <Campo etiqueta="Revisado por (firma clínica)" ayuda="Nombre y cargo de quien lo revisó. Si queda vacío, no se muestra nada.">
              <input style={{ ...inputStyle, width: "100%" }} value={a.revisado_por} onChange={(e) => poner("revisado_por", e.target.value)} />
            </Campo>
            <Campo etiqueta="Ícono (emoji)" ayuda="Se ve en las tarjetas que no tienen portada.">
              <input style={{ ...inputStyle, width: 90 }} value={a.icono} onChange={(e) => poner("icono", e.target.value)} />
            </Campo>
            <Campo etiqueta="Minutos de lectura" ayuda={`Vacío = se calcula solo (${minutosDe(a.cuerpo_es)} min).`}>
              <input style={{ ...inputStyle, width: 90 }} inputMode="numeric" value={a.minutos} onChange={(e) => poner("minutos", e.target.value.replace(/\D/g, ""))} />
            </Campo>
          </div>
          <Campo etiqueta={`Frase del botón de WhatsApp (${lang === "es" ? "español" : "inglés"}, opcional)`} ayuda="Pregunta que aparece sobre el botón al final del artículo. Vacío = la frase general.">
            <input style={{ ...inputStyle, width: "100%" }} value={a[k("cta")]} onChange={(e) => poner(k("cta"), e.target.value)} />
          </Campo>
        </Card>

        {!nuevo && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {publicado && <Btn variant="secondary" icon={EyeOff} disabled={ocupado} onClick={despublicar}>Quitar del sitio</Btn>}
            <Btn variant="danger" icon={Trash2} disabled={ocupado} onClick={eliminar}>Eliminar artículo</Btn>
          </div>
        )}
      </div>
    </>
  );
}
