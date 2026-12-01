import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BellRing, Play, Search, Power } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card, Table } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useAuthStore } from "../store/authStore.js";
import { useDataStore } from "../store/dataStore.js";
import { guardarConfig, leerConfig, leerRecordatorios, revisarCumplimiento } from "../lib/agentes.js";
import { Aviso } from "./piezas.jsx";

// Panel del agente de cumplimiento.
//
// "Revisar (sin enviar)" corre la misma lógica que la pasada nocturna pero no
// manda nada: muestra a quién le escribiría, por qué sesiones y por qué canal,
// y los títulos de la agenda que no supo leer. Es lo que hay que mirar antes de
// encender el agente, y cada vez que alguien diga "a mí me llegó y sí lo había
// registrado".

const NIVEL = { 1: "1 · mismo día", 2: "2 · a los 2 días", 3: "3 · a los 4 días" };
const ESTADO_COLOR = { enviado: T.logrado, omitido: T.inkFaint, fallido: T.apoyo };

export default function CumplimientoPanel() {
  const esMovil = useEsMovil();
  const currentUser = useAuthStore((s) => s.currentUser);
  const users = useDataStore((s) => s.users);
  const children = useDataStore((s) => s.children);
  const nombre = useCallback((id) => users.find((u) => u.id === id)?.name || id, [users]);
  const nino = useCallback((id) => {
    const c = children.find((x) => x.id === id);
    return c ? `${c.name} ${c.lastName || ""}`.trim() : "—";
  }, [children]);

  const [cfg, setCfg] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [revision, setRevision] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);

  const cargar = useCallback(async () => {
    try {
      const [c, h] = await Promise.all([leerConfig("recordatorios"), leerRecordatorios(30)]);
      setCfg(c); setHistorial(h);
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const correr = async (simular) => {
    setError(null); setAviso(null);
    if (!simular && !cfg?.activo) { setError("El agente está apagado: enciéndelo para enviar."); return; }
    setOcupado(true);
    try {
      const r = await revisarCumplimiento(simular);
      setRevision(r);
      if (!simular) {
        setAviso(`Listo: ${r.enviados} enviados, ${r.omitidos} omitidos, ${r.fallidos} fallidos.`);
        cargar();
      }
    } catch (e) { setError(e.message); }
    finally { setOcupado(false); }
  };

  const alternar = async () => {
    const nuevo = { ...cfg, activo: !cfg.activo };
    setOcupado(true); setError(null);
    try { await guardarConfig("recordatorios", nuevo, currentUser.id); setCfg(nuevo); }
    catch (e) { setError(e.message); }
    finally { setOcupado(false); }
  };

  const columnas = useMemo(() => [
    { clave: "created_at", titulo: "Enviado", ancho: "120px",
      celda: (r) => new Date(r.created_at).toLocaleDateString("es-PA", { day: "numeric", month: "short" }) },
    { clave: "specialist_id", titulo: "Terapeuta", ancho: "1.2fr", celda: (r) => nombre(r.specialist_id) },
    { clave: "fecha", titulo: "Sesión", ancho: "1.2fr",
      celda: (r) => <span>{r.fecha}{r.hora ? ` · ${r.hora}` : ""}<br /><span style={{ fontSize: 11.5, color: T.inkFaint }}>{nino(r.child_id)}</span></span> },
    { clave: "nivel", titulo: "Nivel", ancho: "120px", celda: (r) => NIVEL[r.nivel] },
    { clave: "canal", titulo: "Canal", ancho: "100px" },
    { clave: "estado", titulo: "Estado", ancho: "1.3fr",
      celda: (r) => (
        <span title={r.detalle || ""}>
          <b style={{ color: ESTADO_COLOR[r.estado] }}>{r.estado}</b>
          {r.detalle && <span style={{ color: T.inkFaint, fontSize: 11.5 }}> · {r.detalle}</span>}
          {r.respuesta && <div style={{ fontSize: 12, color: T.inkSoft }}>↩ “{r.respuesta}”</div>}
        </span>
      ) },
  ], [nombre, nino]);

  return (
    <>
      <PageHeader
        titulo="Cumplimiento"
        subtitulo="El agente recuerda a cada terapeuta las sesiones de la agenda que no ha registrado."
        acciones={
          <>
            <Btn variant="secondary" icon={Search} disabled={ocupado} onClick={() => correr(true)}>Revisar (sin enviar)</Btn>
            <Btn variant="secondary" icon={Play} disabled={ocupado} onClick={() => correr(false)}>Enviar ahora</Btn>
          </>
        }
      />
      <div style={{ padding: paddingPagina(esMovil) }}>
        {error && <Aviso tono="error">{error}</Aviso>}
        {aviso && <Aviso tono="ok">{aviso}</Aviso>}

        {cfg && (
          <Card style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <BellRing size={22} color={cfg.activo ? T.logrado : T.inkFaint} />
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ fontWeight: 700 }}>{cfg.activo ? "Agente encendido" : "Agente apagado"}</div>
              <div style={{ fontSize: 12.5, color: T.inkSoft, lineHeight: 1.5 }}>
                Cada noche (7 PM) revisa la agenda desde el {cfg.desde}. Nivel 1 el mismo día por WhatsApp;
                nivel 2 a los {cfg.dias?.[1]} días, también por correo; nivel 3 a los {cfg.dias?.[2]} días,
                con llamada y aviso a dirección. El mensaje no lleva el nombre del niño.
              </div>
            </div>
            <Btn variant={cfg.activo ? "danger" : "primary"} icon={Power} disabled={ocupado} onClick={alternar}>
              {cfg.activo ? "Apagar" : "Encender"}
            </Btn>
          </Card>
        )}

        {revision && (
          <Card style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              {revision.simulado ? "Revisión (no se envió nada)" : "Resultado del envío"}
            </div>
            <div style={{ fontSize: 13, color: T.inkSoft, marginBottom: 12 }}>
              {revision.pendientes} {revision.pendientes === 1 ? "sesión pendiente" : "sesiones pendientes"} ·
              {" "}{revision.plan.length} {revision.plan.length === 1 ? "terapeuta por avisar" : "terapeutas por avisar"} ·
              {" "}{revision.sinIdentificar.length} títulos sin identificar
            </div>
            {revision.plan.map((g) => (
              <div key={`${g.specialist_id}-${g.nivel}`} style={{ padding: "8px 0", borderTop: `1px solid ${T.borderSoft}`, fontSize: 13 }}>
                <b>{g.nombre}</b> · nivel {g.nivel} · {g.canales.join(", ")}
                <div style={{ color: T.inkSoft }}>
                  {g.sesiones.map((s) => `${s.fecha} ${s.hora} (${nino(s.child_id)})`).join(" · ")}
                </div>
              </div>
            ))}
            {revision.sinIdentificar.length > 0 && (
              <details style={{ marginTop: 10 }}>
                <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                  Títulos de la agenda que no supo leer (no reciben recordatorio)
                </summary>
                <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 6, lineHeight: 1.6 }}>
                  {revision.sinIdentificar.map((s) => (
                    <div key={s.evento_id}>{s.fecha} · “{s.titulo}” — {s.motivo}</div>
                  ))}
                  <div style={{ marginTop: 6, color: T.inkFaint }}>
                    Para que cuenten, el título debe ser «Niño - Terapeuta» con nombres que existan en AIRA.
                  </div>
                </div>
              </details>
            )}
          </Card>
        )}

        <div style={{ fontWeight: 700, margin: "6px 0 10px" }}>Últimos 30 días</div>
        <Table columnas={columnas} filas={historial} ordenInicial={{ clave: "created_at", dir: "desc" }}
          vacio="Todavía no se ha enviado ningún recordatorio." />
      </div>
    </>
  );
}
