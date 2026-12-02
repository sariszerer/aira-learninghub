import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, ExternalLink } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card, EmptyNote } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { Aviso, Etiqueta } from "../agentes/piezas.jsx";
import { listarArticulos, tieneIngles, urlPublica } from "../lib/blogArticulos.js";

// Lista de artículos del blog (airalearninghub.com/blog). Se escriben y se
// publican aquí; el editor está en EditorArticulo.jsx.

const fecha = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("es-PA", { day: "numeric", month: "short", year: "numeric" }) : "—");

export default function ArticulosBlog() {
  const esMovil = useEsMovil();
  const navegar = useNavigate();
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { listarArticulos().then(setLista).catch((e) => setError(e.message)); }, []);

  return (
    <>
      <PageHeader
        titulo="Blog"
        subtitulo="Escribe y publica los artículos de airalearninghub.com/blog."
        acciones={<Btn icon={Plus} onClick={() => navegar("/blog/nuevo")}>Nuevo artículo</Btn>}
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 920 }}>
        {error && <Aviso tono="error">{error}</Aviso>}
        {lista === null && !error && <EmptyNote>Cargando…</EmptyNote>}
        {lista?.length === 0 && <EmptyNote>Todavía no hay artículos. Crea el primero con «Nuevo artículo».</EmptyNote>}

        <div style={{ display: "grid", gap: 10 }}>
          {(lista || []).map((a) => {
            const publicado = a.estado === "publicado";
            return (
              <Card key={a.id} style={{ cursor: "pointer", padding: 16 }} onClick={() => navegar(`/blog/${a.id}`)}>
                <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                  {a.imagen_url && <img src={a.imagen_url} alt="" style={{ width: 64, height: 48, objectFit: "cover", borderRadius: 8, flexShrink: 0 }} />}
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontWeight: 600, color: T.ink }}>{a.titulo_es}</div>
                    <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 2 }}>
                      {publicado ? `Publicado ${fecha(a.publicado)}` : `Borrador · editado ${fecha(a.updated_at?.slice(0, 10))}`}
                      {" · "}Español{tieneIngles({ cuerpo_en: a.cuerpo_en }) ? " + English" : ""}
                    </div>
                  </div>
                  {publicado
                    ? <Etiqueta color={T.logrado} fondo={T.logradoTint}>Publicado</Etiqueta>
                    : <Etiqueta>Borrador</Etiqueta>}
                  {publicado && (
                    <a href={urlPublica(a)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Ver en el sitio" style={{ color: T.brand, display: "flex" }}>
                      <ExternalLink size={16} />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </>
  );
}
