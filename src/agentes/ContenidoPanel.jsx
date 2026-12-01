import React, { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Link2, FileText, Search, Copy, Archive, CheckCircle2 } from "lucide-react";
import { T, inputStyle } from "../theme.js";
import { Btn, Card, EmptyNote, Tabs } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useAuthStore } from "../store/authStore.js";
import { actualizarContenido, crearContenido, guardarConfig, leerConfig, leerContenidos } from "../lib/agentes.js";
import { Aviso, Etiqueta, TextoLargo } from "./piezas.jsx";

// Agente de contenido: Good Inside y Conscious Discipline, en la voz de AIRA.
//
// Tres entradas: un enlace público, un texto pegado (lo que Sarita lee en su
// membresía de Good Inside, que pide iniciar sesión) o un tema para que el
// agente busque en las páginas públicas. El agente trabaja en segundo plano;
// la tarjeta aparece "procesando" y se completa sola.

const MODOS = [
  { id: "tema", label: "Buscar un tema", icon: Search },
  { id: "url", label: "Un enlace", icon: Link2 },
  { id: "texto", label: "Pegar texto", icon: FileText },
];

export default function ContenidoPanel() {
  const esMovil = useEsMovil();
  const currentUser = useAuthStore((s) => s.currentUser);
  const [modo, setModo] = useState("tema");
  const [entrada, setEntrada] = useState("");
  const [lista, setLista] = useState(null);
  const [abierto, setAbierto] = useState(null);
  const [estilo, setEstilo] = useState(null);
  const [editandoEstilo, setEditandoEstilo] = useState(false);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const sondeo = useRef(null);

  const cargar = useCallback(async () => {
    try { setLista(await leerContenidos()); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
    cargar();
    leerConfig("contenido_estilo").then((v) => setEstilo(v?.texto || "")).catch(() => {});
  }, [cargar]);

  const procesando = (lista || []).some((c) => c.estado === "procesando");
  useEffect(() => {
    if (!procesando) return undefined;
    sondeo.current = setInterval(cargar, 8000);
    return () => clearInterval(sondeo.current);
  }, [procesando, cargar]);

  const enviar = async () => {
    const v = entrada.trim();
    setError(null); setAviso(null);
    if (!v) {
      setError(modo === "url" ? "Pega el enlace que quieres analizar." : modo === "texto" ? "Pega el texto que quieres analizar." : "Escribe el tema que quieres buscar.");
      return;
    }
    try {
      await crearContenido({ [modo]: v });
      setEntrada("");
      await cargar();
    } catch (e) { setError(e.message); }
  };

  const guardarEstilo = async () => {
    try { await guardarConfig("contenido_estilo", { texto: estilo }, currentUser.id); setEditandoEstilo(false); setAviso("Guía de estilo guardada."); }
    catch (e) { setError(e.message); }
  };

  const cambiarEstado = async (c, estado) => {
    try { await actualizarContenido(c.id, { estado }); await cargar(); } catch (e) { setError(e.message); }
  };

  const copiar = async (c) => {
    const texto = `${c.titulo}\n\n${c.adaptacion}\n\nFuentes:\n${(c.fuentes || []).map((f) => `- ${f.titulo}: ${f.url}`).join("\n")}`;
    try { await navigator.clipboard.writeText(texto); setAviso("Texto copiado."); } catch { setError("No se pudo copiar."); }
  };

  const visibles = (lista || []).filter((c) => c.estado !== "archivado");

  return (
    <>
      <PageHeader
        titulo="Contenido educativo"
        subtitulo="Good Inside y Conscious Discipline, analizados y adaptados a la voz de AIRA."
        acciones={<Btn variant="secondary" size="sm" onClick={() => setEditandoEstilo((x) => !x)}>Guía de estilo</Btn>}
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 920 }}>
        {error && <Aviso tono="error">{error}</Aviso>}
        {aviso && <Aviso tono="ok">{aviso}</Aviso>}

        {editandoEstilo && (
          <Card style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Cómo escribe AIRA</div>
            <textarea value={estilo || ""} onChange={(e) => setEstilo(e.target.value)} rows={7}
              style={{ ...inputStyle, width: "100%", resize: "vertical", lineHeight: 1.5 }} />
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <Btn size="sm" onClick={guardarEstilo}>Guardar</Btn>
              <Btn size="sm" variant="secondary" onClick={() => setEditandoEstilo(false)}>Cancelar</Btn>
            </div>
          </Card>
        )}

        <Card style={{ marginBottom: 16 }}>
          <Tabs tabs={MODOS} activo={modo} onCambiar={setModo} />
          <div style={{ marginTop: 12 }}>
            {modo === "texto" ? (
              <textarea value={entrada} onChange={(e) => setEntrada(e.target.value)} rows={8}
                placeholder="Pega aquí el artículo, la transcripción del episodio o tus notas de Good Inside."
                style={{ ...inputStyle, width: "100%", resize: "vertical" }} />
            ) : (
              <input value={entrada} onChange={(e) => setEntrada(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && enviar()}
                placeholder={modo === "url" ? "https://www.goodinside.com/blog/…" : "Tema: berrinches, hermanos, límites con pantallas, ansiedad al dormir…"}
                style={{ ...inputStyle, width: "100%" }} />
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
            <Btn icon={BookOpen} onClick={enviar}>Analizar y adaptar</Btn>
            <span style={{ fontSize: 12, color: T.inkFaint, flex: 1, minWidth: 220, lineHeight: 1.45 }}>
              El área de miembros de Good Inside pide iniciar sesión: para ese material, pega el texto.
              El resultado parafrasea y cita la fuente; es para uso interno y como base de material propio.
            </span>
          </div>
        </Card>

        {lista && !visibles.length && <EmptyNote>Todavía no hay contenido.</EmptyNote>}
        {visibles.map((c) => {
          const abiertoEste = abierto === c.id;
          return (
            <Card key={c.id} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <Etiqueta>{c.modo === "url" ? "Enlace" : c.modo === "texto" ? "Texto" : "Tema"}</Etiqueta>
                {c.estado === "procesando" && <Etiqueta color="#B45309" fondo={T.procesoTint}>Procesando…</Etiqueta>}
                {c.estado === "error" && <Etiqueta color={T.apoyo} fondo={T.apoyoTint}>Error</Etiqueta>}
                {c.estado === "aprobado" && <Etiqueta color={T.logrado} fondo={T.logradoTint}>Aprobado</Etiqueta>}
                <span style={{ marginLeft: "auto", fontSize: 12, color: T.inkFaint }}>
                  {new Date(c.created_at).toLocaleDateString("es-PA", { day: "numeric", month: "short" })}
                </span>
              </div>
              <button onClick={() => setAbierto(abiertoEste ? null : c.id)} style={{
                display: "block", background: "none", border: "none", padding: 0, marginTop: 8, cursor: "pointer",
                textAlign: "left", fontFamily: T.font, fontWeight: 700, fontSize: 14.5, color: T.ink,
              }}>
                {c.titulo || c.tema || c.fuente_url || "Sin título"}
              </button>
              {c.estado === "error" && <div style={{ fontSize: 12.5, color: T.apoyo, marginTop: 6 }}>{c.error}</div>}
              {c.resumen && <div style={{ fontSize: 13, color: T.inkSoft, marginTop: 6, lineHeight: 1.5 }}>{c.resumen}</div>}

              {abiertoEste && c.estado !== "procesando" && c.estado !== "error" && (
                <div style={{ marginTop: 12, borderTop: `1px solid ${T.borderSoft}`, paddingTop: 12 }}>
                  {(c.ideas || []).length > 0 && (
                    <>
                      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Ideas clave</div>
                      <ul style={{ margin: "0 0 12px", paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
                        {c.ideas.map((i, k) => <li key={k}>{i}</li>)}
                      </ul>
                    </>
                  )}
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Para las familias, en la voz de AIRA</div>
                  <TextoLargo texto={c.adaptacion} style={{ background: T.surfaceSunk, borderRadius: T.radiusSm, padding: 14 }} />
                  {c.conexion_cd && (
                    <div style={{ fontSize: 13, color: T.inkSoft, marginTop: 10, lineHeight: 1.5 }}>
                      <b>Conscious Discipline:</b> {c.conexion_cd}
                    </div>
                  )}
                  {(c.fuentes || []).length > 0 && (
                    <div style={{ fontSize: 12.5, marginTop: 10 }}>
                      {c.fuentes.map((f, k) => (
                        <div key={k}><a href={f.url} target="_blank" rel="noreferrer" style={{ color: T.brand }}>{f.titulo || f.url}</a></div>
                      ))}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                    <Btn size="sm" variant="secondary" icon={Copy} onClick={() => copiar(c)}>Copiar texto</Btn>
                    {c.estado !== "aprobado" && <Btn size="sm" variant="subtle" icon={CheckCircle2} onClick={() => cambiarEstado(c, "aprobado")}>Aprobar</Btn>}
                    <Btn size="sm" variant="link" icon={Archive} onClick={() => cambiarEstado(c, "archivado")}>Archivar</Btn>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
