import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Megaphone, Check, X, ExternalLink, Search } from "lucide-react";
import { T, inputStyle } from "../theme.js";
import { Btn, Card, EmptyNote, Tabs } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useAuthStore } from "../store/authStore.js";
import { actualizarOportunidad, buscarOportunidades, leerConfig, leerOportunidades } from "../lib/agentes.js";
import { Aviso, Etiqueta } from "./piezas.jsx";

// Oportunidades de relaciones públicas.
//
// Tres vistas con un solo flujo: Propuestas (el agente las trae; se aprueban o
// descartan una por una) → En seguimiento (aprobadas y en curso, con notas
// fechadas) → Cerradas (logradas, perdidas, descartadas).

const TIPO = {
  medio: "Medio", evento: "Evento", premio: "Premio", alianza: "Alianza",
  podcast: "Podcast", convocatoria: "Convocatoria", otro: "Otro",
};
const VISTAS = [
  { id: "propuesta", label: "Propuestas" },
  { id: "seguimiento", label: "En seguimiento" },
  { id: "cerradas", label: "Cerradas" },
];
const EN_VISTA = {
  propuesta: ["propuesta"],
  seguimiento: ["aprobada", "en_curso"],
  cerradas: ["lograda", "perdida", "descartada"],
};
const ESTADO_TXT = {
  aprobada: "Aprobada", en_curso: "En curso", lograda: "Lograda", perdida: "Perdida", descartada: "Descartada",
};

export default function OportunidadesPanel() {
  const esMovil = useEsMovil();
  const currentUser = useAuthStore((s) => s.currentUser);
  const [lista, setLista] = useState(null);
  const [vista, setVista] = useState("propuesta");
  const [enfoque, setEnfoque] = useState("");
  const [busqueda, setBusqueda] = useState(null);   // agente_config.oportunidades_ultima
  const [error, setError] = useState(null);
  const sondeo = useRef(null);

  const cargar = useCallback(async () => {
    try {
      const [l, b] = await Promise.all([leerOportunidades(), leerConfig("oportunidades_ultima")]);
      setLista(l); setBusqueda(b);
      return b;
    } catch (e) { setError(e.message); return null; }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  // Mientras el agente busca (puede tardar un par de minutos), se consulta
  // cada 10 s y las propuestas aparecen solas al terminar.
  useEffect(() => {
    if (busqueda?.estado !== "buscando") return undefined;
    sondeo.current = setInterval(cargar, 10_000);
    return () => clearInterval(sondeo.current);
  }, [busqueda?.estado, cargar]);

  const buscar = async () => {
    setError(null);
    try {
      await buscarOportunidades(enfoque.trim());
      setBusqueda({ estado: "buscando", inicio: new Date().toISOString() });
    } catch (e) { setError(e.message); }
  };

  const cambiar = async (o, cambios) => {
    setError(null);
    try {
      const fila = await actualizarOportunidad(o.id, cambios);
      setLista((l) => l.map((x) => (x.id === fila.id ? fila : x)));
    } catch (e) { setError(e.message); }
  };

  const decidir = (o, estado) => cambiar(o, { estado, decidido_por: currentUser.id, decidido_at: new Date().toISOString() });

  const visibles = useMemo(
    () => (lista || []).filter((o) => EN_VISTA[vista].includes(o.estado)),
    [lista, vista],
  );
  const conteo = (v) => (lista || []).filter((o) => EN_VISTA[v].includes(o.estado)).length;

  return (
    <>
      <PageHeader
        titulo="Oportunidades de RR. PP."
        subtitulo="El agente busca medios, eventos, premios y alianzas para AIRA. Tú decides una por una."
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 920 }}>
        {error && <Aviso tono="error">{error}</Aviso>}

        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={enfoque} onChange={(e) => setEnfoque(e.target.value)}
              placeholder="Enfoque opcional: p. ej. «charlas en colegios en enero» o «medios de salud»"
              style={{ ...inputStyle, flex: 1, minWidth: 220 }}
            />
            <Btn icon={Search} disabled={busqueda?.estado === "buscando"} onClick={buscar}>
              {busqueda?.estado === "buscando" ? "Buscando…" : "Buscar oportunidades"}
            </Btn>
          </div>
          {busqueda && (
            <div style={{ fontSize: 12, color: busqueda.estado === "error" ? T.apoyo : T.inkFaint, marginTop: 8 }}>
              {busqueda.estado === "buscando" && "El agente está investigando en la web; puede tardar un par de minutos."}
              {busqueda.estado === "listo" && `Última búsqueda: ${new Date(busqueda.fin).toLocaleString("es-PA")} · ${busqueda.nuevas} nuevas.`}
              {busqueda.estado === "error" && `La última búsqueda falló: ${busqueda.error}`}
            </div>
          )}
        </Card>

        <Tabs
          tabs={VISTAS.map((v) => ({ ...v, label: `${v.label} (${conteo(v.id)})` }))}
          activo={vista} onCambiar={setVista}
        />

        <div style={{ marginTop: 14 }}>
          {lista && !visibles.length && <EmptyNote>Nada por aquí.</EmptyNote>}
          {visibles.map((o) => (
            <Oportunidad key={o.id} o={o} vista={vista} onDecidir={decidir} onCambiar={cambiar} usuario={currentUser} />
          ))}
        </div>
      </div>
    </>
  );
}

function Oportunidad({ o, vista, onDecidir, onCambiar, usuario }) {
  const [nota, setNota] = useState("");
  const agregarNota = () => {
    if (!nota.trim()) return;
    const entrada = { fecha: new Date().toISOString(), texto: nota.trim(), por: usuario.name };
    onCambiar(o, { seguimiento: [...(o.seguimiento || []), entrada] });
    setNota("");
  };

  return (
    <Card style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <Megaphone size={15} color={T.brand} />
        <Etiqueta color={T.brand} fondo={T.brandTint}>{TIPO[o.tipo] || o.tipo}</Etiqueta>
        {o.organizacion && <span style={{ fontSize: 12.5, color: T.inkSoft }}>{o.organizacion}</span>}
        {o.fecha_limite && <Etiqueta color="#B45309" fondo={T.procesoTint}>Hasta {o.fecha_limite}</Etiqueta>}
        {vista !== "propuesta" && <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, color: T.inkSoft }}>{ESTADO_TXT[o.estado]}</span>}
      </div>
      <div style={{ fontWeight: 700, fontSize: 14.5, color: T.ink, marginBottom: 6 }}>{o.titulo}</div>
      {o.descripcion && <div style={{ fontSize: 13.5, lineHeight: 1.55, marginBottom: 6 }}>{o.descripcion}</div>}
      {o.por_que && <div style={{ fontSize: 13, color: T.inkSoft, lineHeight: 1.5 }}><b>Por qué a AIRA:</b> {o.por_que}</div>}
      {o.accion_sugerida && <div style={{ fontSize: 13, color: T.inkSoft, lineHeight: 1.5, marginTop: 4 }}><b>Primer paso:</b> {o.accion_sugerida}</div>}
      {o.enlace && (
        <a href={o.enlace} target="_blank" rel="noreferrer"
          style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12.5, color: T.brand, marginTop: 8 }}>
          Ver fuente <ExternalLink size={12} />
        </a>
      )}

      {vista === "propuesta" && (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <Btn size="sm" icon={Check} onClick={() => onDecidir(o, "aprobada")}>Aprobar</Btn>
          <Btn size="sm" variant="secondary" icon={X} onClick={() => onDecidir(o, "descartada")}>Descartar</Btn>
        </div>
      )}

      {vista === "seguimiento" && (
        <div style={{ marginTop: 12, borderTop: `1px solid ${T.borderSoft}`, paddingTop: 10 }}>
          {(o.seguimiento || []).map((s, i) => (
            <div key={i} style={{ fontSize: 12.5, color: T.inkSoft, marginBottom: 4 }}>
              <b>{new Date(s.fecha).toLocaleDateString("es-PA", { day: "numeric", month: "short" })}</b> · {s.texto}
              <span style={{ color: T.inkFaint }}> — {s.por}</span>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
            <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Añadir avance (p. ej. «Escribí a la productora»)"
              onKeyDown={(e) => e.key === "Enter" && agregarNota()}
              style={{ ...inputStyle, flex: 1, minWidth: 200, fontSize: 13 }} />
            <Btn size="sm" variant="secondary" onClick={agregarNota}>Anotar</Btn>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            {o.estado === "aprobada" && <Btn size="sm" variant="subtle" onClick={() => onCambiar(o, { estado: "en_curso" })}>Marcar en curso</Btn>}
            <Btn size="sm" variant="subtle" onClick={() => onCambiar(o, { estado: "lograda" })}>Lograda</Btn>
            <Btn size="sm" variant="secondary" onClick={() => onCambiar(o, { estado: "perdida" })}>No se dio</Btn>
          </div>
        </div>
      )}

      {vista === "cerradas" && o.estado !== "descartada" && (o.seguimiento || []).length > 0 && (
        <div style={{ fontSize: 12, color: T.inkFaint, marginTop: 8 }}>{o.seguimiento.length} avances registrados</div>
      )}
      {vista === "cerradas" && o.estado === "descartada" && (
        <Btn size="sm" variant="link" onClick={() => onCambiar(o, { estado: "propuesta" })}>Volver a propuestas</Btn>
      )}
    </Card>
  );
}
