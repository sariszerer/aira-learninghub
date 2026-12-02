import React, { useCallback, useEffect, useRef, useState } from "react";
import { Upload, Copy, Trash2, Link2, Image as Icono } from "lucide-react";
import { T, inputStyle } from "../theme.js";
import { Btn, Card, EmptyNote } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { Aviso } from "../agentes/piezas.jsx";
import { borrarImagen, fragmentoMarkdown, listarImagenes, subirImagen } from "../lib/imagenesBlog.js";

// Biblioteca de imágenes del blog (airalearninghub.com/blog).
//
// Se suben aquí y se usan en los artículos: el editor del blog las ofrece con
// su botón «Imagen», o se copia el bloque Markdown (con descripción para
// buscadores y lectores de pantalla) y se pega en el texto.
// Se guardan en Storage y se ven en el sitio sin sesión, por eso el aviso de
// autorización de las familias va arriba y no al final.

const kb = (b) => (b == null ? "" : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

export default function ImagenesBlog() {
  const esMovil = useEsMovil();
  const [lista, setLista] = useState(null);
  const [subiendo, setSubiendo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [alt, setAlt] = useState({});   // nombre → descripción
  const [pie, setPie] = useState({});   // nombre → pie de foto
  const [errorAlt, setErrorAlt] = useState(null); // nombre de la tarjeta sin descripción
  const entrada = useRef(null);

  const cargar = useCallback(async () => {
    try { setLista(await listarImagenes()); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const subir = async (archivos) => {
    const imagenes = [...archivos];
    if (!imagenes.length) return;
    setSubiendo(true); setError(null); setAviso(null);
    const fallos = [];
    let hechas = 0;
    for (const a of imagenes) {
      try { await subirImagen(a); hechas++; } catch (e) { fallos.push(e.message); }
    }
    setSubiendo(false);
    if (hechas) setAviso(hechas === 1 ? "Imagen subida." : `${hechas} imágenes subidas.`);
    if (fallos.length) setError(fallos.join(" "));
    if (entrada.current) entrada.current.value = "";
    cargar();
  };

  const copiar = async (texto, mensaje) => {
    setError(null);
    try { await navigator.clipboard.writeText(texto); setAviso(mensaje); }
    catch { setError("El navegador no dejó copiar. Selecciona el texto y cópialo a mano."); }
  };

  const copiarBloque = (img) => {
    if (!(alt[img.nombre] || "").trim()) { setErrorAlt(img.nombre); return; }
    setErrorAlt(null);
    copiar(fragmentoMarkdown({ url: img.url, alt: alt[img.nombre], pie: pie[img.nombre] }), "Copiado. Pégalo en el texto del artículo donde va la imagen (o usa el botón «Imagen» del editor).");
  };

  const borrar = async (img) => {
    if (!window.confirm(`¿Eliminar ${img.nombre}? Si un artículo la usa, dejará de verse.`)) return;
    setError(null);
    try { await borrarImagen(img.nombre); setAviso("Imagen eliminada."); cargar(); } catch (e) { setError(e.message); }
  };

  return (
    <>
      <PageHeader
        titulo="Imágenes del blog"
        subtitulo="Sube las fotos de los artículos. En el editor del blog las eliges con el botón «Imagen»."
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 980 }}>
        <Aviso tono="error">
          Estas imágenes son públicas: cualquiera con el enlace las ve. Sube fotos de niños solo con la autorización escrita de la familia, y evita nombres o letreros que identifiquen a un niño.
        </Aviso>
        {error && <Aviso tono="error">{error}</Aviso>}
        {aviso && <Aviso tono="ok">{aviso}</Aviso>}

        <Card style={{ marginBottom: 20 }}>
          <div
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastrando(false); subir(e.dataTransfer.files); }}
            style={{
              border: `2px dashed ${arrastrando ? T.brand : T.border}`, borderRadius: T.radiusSm, padding: "28px 16px",
              textAlign: "center", background: arrastrando ? T.surfaceSunk : "transparent",
            }}
          >
            <Icono size={26} color={T.inkSoft} />
            <div style={{ fontWeight: 600, color: T.ink, marginTop: 8 }}>Arrastra las fotos aquí</div>
            <div style={{ fontSize: 12.5, color: T.inkSoft, margin: "4px 0 14px" }}>
              JPG, PNG o WebP. Se reducen solas (máximo 1600 px) y pierden los datos de ubicación del celular.
            </div>
            <input
              ref={entrada} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple
              onChange={(e) => subir(e.target.files)} style={{ display: "none" }} id="subir-imagenes-blog"
            />
            <Btn icon={Upload} disabled={subiendo} onClick={() => entrada.current?.click()}>
              {subiendo ? "Subiendo…" : "Elegir fotos"}
            </Btn>
          </div>
        </Card>

        {lista === null && <EmptyNote>Cargando…</EmptyNote>}
        {lista?.length === 0 && <EmptyNote>Todavía no hay imágenes.</EmptyNote>}

        <div style={{ display: "grid", gridTemplateColumns: esMovil ? "1fr" : "repeat(auto-fill, minmax(290px, 1fr))", gap: 16 }}>
          {(lista || []).map((img) => (
            <Card key={img.nombre} style={{ padding: 0, overflow: "hidden" }}>
              <img src={img.url} alt={alt[img.nombre] || ""} loading="lazy" style={{ width: "100%", height: 170, objectFit: "cover", display: "block", background: T.surfaceSunk }} />
              <div style={{ padding: 14 }}>
                <div style={{ fontSize: 12, color: T.inkSoft, wordBreak: "break-all", marginBottom: 10 }}>
                  {img.nombre}{img.bytes != null ? ` · ${kb(img.bytes)}` : ""}
                </div>
                <input
                  style={{ ...inputStyle, marginBottom: 8, borderColor: errorAlt === img.nombre ? T.apoyo : undefined }}
                  placeholder="Descripción de la imagen (obligatoria)"
                  value={alt[img.nombre] || ""}
                  onChange={(e) => { setAlt({ ...alt, [img.nombre]: e.target.value }); if (errorAlt === img.nombre) setErrorAlt(null); }}
                />
                {errorAlt === img.nombre && (
                  <div style={{ fontSize: 12, color: T.apoyo, margin: "-4px 0 8px" }}>
                    Escribe qué se ve en la foto. Google y los lectores de pantalla la usan.
                  </div>
                )}
                <input
                  style={{ ...inputStyle, marginBottom: 10 }}
                  placeholder="Pie de foto (opcional)"
                  value={pie[img.nombre] || ""}
                  onChange={(e) => setPie({ ...pie, [img.nombre]: e.target.value })}
                />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Btn icon={Copy} onClick={() => copiarBloque(img)}>Copiar bloque</Btn>
                  <Btn variant="secondary" icon={Link2} onClick={() => copiar(img.url, "Enlace copiado.")}>Enlace</Btn>
                  <Btn variant="danger" icon={Trash2} onClick={() => borrar(img)}>Eliminar</Btn>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
