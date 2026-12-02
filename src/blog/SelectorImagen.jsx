import React, { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { T, inputStyle } from "../theme.js";
import { Btn } from "../ui/index.js";
import { listarImagenes, subirImagen } from "../lib/imagenesBlog.js";

// Subir una imagen o elegir una de las ya subidas. Lo usan el botón «Imagen» del
// texto del artículo y la portada. Con `pedirDescripcion` (imagen dentro del
// texto) no se deja elegir ni subir sin describir qué se ve: la leen Google y
// los lectores de pantalla.

export default function SelectorImagen({ onElegir, pedirDescripcion = false }) {
  const [lista, setLista] = useState(null);
  const [alt, setAlt] = useState("");
  const [errorAlt, setErrorAlt] = useState(false);
  const [error, setError] = useState(null);
  const [subiendo, setSubiendo] = useState(false);
  const entrada = useRef(null);

  useEffect(() => { listarImagenes().then(setLista).catch((e) => setError(e.message)); }, []);

  const elegir = (img) => {
    if (pedirDescripcion && !alt.trim()) { setErrorAlt(true); return false; }
    setErrorAlt(false);
    onElegir({ url: img.url, nombre: img.nombre, alt: alt.trim() });
    return true;
  };

  const subir = async (archivos) => {
    const archivo = archivos?.[0];
    if (!archivo) return;
    if (pedirDescripcion && !alt.trim()) { setErrorAlt(true); if (entrada.current) entrada.current.value = ""; return; }
    setSubiendo(true); setError(null);
    try { elegir(await subirImagen(archivo)); }
    catch (e) { setError(e.message); }
    finally { setSubiendo(false); if (entrada.current) entrada.current.value = ""; }
  };

  return (
    <div style={{ border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: 12, marginBottom: 10 }}>
      {pedirDescripcion && (
        <>
          <input
            style={{ ...inputStyle, width: "100%", marginBottom: 6, borderColor: errorAlt ? T.apoyo : undefined }}
            placeholder="Describe qué se ve en la foto (obligatorio)" value={alt}
            onChange={(e) => { setAlt(e.target.value); setErrorAlt(false); }}
          />
          {errorAlt && <div style={{ fontSize: 12, color: T.apoyo, marginBottom: 6 }}>Escribe la descripción antes de subir o elegir la foto.</div>}
        </>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => subir(e.target.files)} style={{ display: "none" }} />
        <Btn size="sm" icon={Upload} disabled={subiendo} onClick={() => entrada.current?.click()}>{subiendo ? "Subiendo…" : "Subir imagen"}</Btn>
        <span style={{ fontSize: 12.5, color: T.inkSoft }}>o elige una de las que ya subiste:</span>
      </div>
      {error && <div style={{ fontSize: 12.5, color: T.apoyo, marginBottom: 8 }}>{error}</div>}
      {lista === null && !error && <div style={{ fontSize: 13, color: T.inkSoft }}>Cargando…</div>}
      {lista?.length === 0 && <div style={{ fontSize: 13, color: T.inkSoft }}>Todavía no hay imágenes subidas.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 8 }}>
        {(lista || []).map((img) => (
          <img key={img.nombre} src={img.url} alt={img.nombre} title={img.nombre} onClick={() => elegir(img)}
            style={{ width: "100%", height: 80, objectFit: "cover", borderRadius: 6, cursor: "pointer", border: `1px solid ${T.border}` }} />
        ))}
      </div>
    </div>
  );
}
