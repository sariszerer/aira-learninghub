import React, { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card, Table } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useDataStore } from "../store/dataStore.js";
import { calcularActividad, hoyEnPanama, rangoDe, resumenEnTexto, TIPOS_REGISTRO } from "../lib/actividad.js";
import { Aviso } from "./piezas.jsx";

// Quién ha llenado los expedientes. Es un conteo de lo que ya está en la base,
// sin IA: cada número se puede comprobar abriendo el expediente. El cálculo
// vive en lib/actividad.js; aquí solo se elige el periodo y se dibuja.

const PERIODOS = [7, 14, 30];

const fechaCorta = (f) => {
  if (!f) return "nunca";
  const [, m, d] = f.split("-");
  return `${Number(d)}/${Number(m)}`;
};

const Cifra = ({ valor, etiqueta, tono }) => (
  <div style={{ flex: "1 1 130px" }}>
    <div style={{ fontSize: 26, fontWeight: 700, color: tono || T.ink, letterSpacing: "-0.02em" }}>{valor}</div>
    <div style={{ fontSize: 12.5, color: T.inkSoft }}>{etiqueta}</div>
  </div>
);

export default function ActividadPanel() {
  const esMovil = useEsMovil();
  const [dias, setDias] = useState(7);
  const [aviso, setAviso] = useState(null);

  const dataLoaded = useDataStore((s) => s.dataLoaded);
  const children = useDataStore((s) => s.children);
  const users = useDataStore((s) => s.users);
  const sessions = useDataStore((s) => s.sessions);
  const documents = useDataStore((s) => s.documents);
  const objectives = useDataStore((s) => s.objectives);
  const meetings = useDataStore((s) => s.meetings);
  const evolutionReports = useDataStore((s) => s.evolutionReports);
  const parentReports = useDataStore((s) => s.parentReports);

  const r = useMemo(
    () => calcularActividad(
      { children, users, sessions, documents, objectives, meetings, evolutionReports, parentReports },
      rangoDe(dias, hoyEnPanama()),
    ),
    [dias, children, users, sessions, documents, objectives, meetings, evolutionReports, parentReports],
  );

  const copiar = async () => {
    try { await navigator.clipboard.writeText(resumenEnTexto(r)); setAviso("Resumen copiado. Pégalo en WhatsApp o en un correo."); }
    catch { setAviso("No se pudo copiar. Selecciona la tabla y cópiala a mano."); }
  };

  const columnasEspecialista = useMemo(() => [
    { clave: "nombre", titulo: "Especialista", ancho: "1.4fr", celda: (e) => <b>{e.nombre}</b> },
    { clave: "total", titulo: "Registros", ancho: "100px",
      celda: (e) => <b style={{ color: e.total === 0 ? T.apoyo : T.ink }}>{e.total}</b> },
    { clave: "detalle", titulo: "Qué subió", ancho: "1.6fr", ordenable: false,
      celda: (e) => {
        const partes = TIPOS_REGISTRO.filter((t) => e.conteo[t.clave] > 0)
          .map((t) => `${e.conteo[t.clave]} ${e.conteo[t.clave] === 1 ? t.uno : t.etiqueta.toLowerCase()}`);
        return partes.length ? partes.join(" · ") : <span style={{ color: T.inkFaint }}>nada en el periodo</span>;
      } },
    { clave: "sinRegistro", titulo: "Niños sin registro suyo", ancho: "1.6fr",
      valor: (e) => e.sinRegistro.length,
      celda: (e) => e.asignados === 0 ? <span style={{ color: T.inkFaint }}>sin niños asignados</span> : (
        <span title={e.sinRegistro.join(", ")}>
          <b style={{ color: e.sinRegistro.length ? T.apoyo : T.logrado }}>{e.sinRegistro.length} de {e.asignados}</b>
          {e.sinRegistro.length > 0 && (
            <div style={{ fontSize: 11.5, color: T.inkFaint, lineHeight: 1.4 }}>{e.sinRegistro.join(", ")}</div>
          )}
        </span>
      ) },
    { clave: "ultima", titulo: "Último registro", ancho: "120px",
      valor: (e) => e.ultima, celda: (e) => fechaCorta(e.ultima) },
  ], []);

  const columnasNino = useMemo(() => [
    { clave: "nombre", titulo: "Expediente", ancho: "1.4fr",
      celda: (n) => <span><b>{n.nombre}</b>{n.tipo === "acudiente" && <span style={{ color: T.inkFaint, fontSize: 11.5 }}> · madre o padre</span>}</span> },
    { clave: "total", titulo: "Registros", ancho: "100px",
      celda: (n) => <b style={{ color: n.total === 0 ? T.apoyo : T.ink }}>{n.total}</b> },
    { clave: "quienes", titulo: "Quién", ancho: "1.4fr", ordenable: false,
      celda: (n) => n.quienes.length ? n.quienes.join(", ") : <span style={{ color: T.inkFaint }}>nadie</span> },
    { clave: "ultima", titulo: "Último registro", ancho: "120px",
      valor: (n) => n.ultima, celda: (n) => fechaCorta(n.ultima) },
  ], []);

  const filasNino = useMemo(() => [...r.porNino].sort((a, b) => a.total - b.total), [r]);

  return (
    <>
      <PageHeader
        titulo="Actividad"
        subtitulo="Quién ha llenado los expedientes en los últimos días. Cuenta sesiones, documentos, objetivos, minutas y reportes."
        acciones={
          <>
            {PERIODOS.map((d) => (
              <Btn key={d} variant={dias === d ? "primary" : "secondary"} onClick={() => setDias(d)}>{d} días</Btn>
            ))}
            <Btn variant="secondary" icon={Copy} onClick={copiar}>Copiar resumen</Btn>
          </>
        }
      />
      <div style={{ padding: paddingPagina(esMovil) }}>
        {aviso && <Aviso tono="ok">{aviso}</Aviso>}

        {/* Sin la primera carga todo está en cero, y "0 registros" sería mentira. */}
        {!dataLoaded ? <div style={{ fontSize: 13, color: T.inkSoft }}>Cargando los datos…</div> : (<>
        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <Cifra valor={r.totales.todo} etiqueta={`registros del ${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)}`} />
            <Cifra valor={r.ninosSinMovimiento} etiqueta={`de ${r.ninosVigilados} expedientes sin movimiento`}
              tono={r.ninosSinMovimiento ? T.apoyo : T.logrado} />
            {TIPOS_REGISTRO.map((t) => <Cifra key={t.clave} valor={r.totales[t.clave]} etiqueta={t.etiqueta.toLowerCase()} />)}
          </div>
          <div style={{ fontSize: 12, color: T.inkFaint, marginTop: 12, lineHeight: 1.5 }}>
            Cada registro cuenta en la fecha que lleva (la de la sesión, la del documento), no el día en que se subió.
            No entran los expedientes inactivos.
          </div>
        </Card>

        <div style={{ fontWeight: 700, margin: "6px 0 10px" }}>Por especialista</div>
        <Table columnas={columnasEspecialista} filas={r.porEspecialista}
          ordenInicial={{ clave: "total", dir: "asc" }} vacio="Todavía no hay especialistas con niños asignados." />

        <div style={{ fontWeight: 700, margin: "24px 0 10px" }}>Por expediente <span style={{ fontWeight: 400, color: T.inkFaint, fontSize: 12.5 }}>· primero los que no se han movido</span></div>
        <Table columnas={columnasNino} filas={filasNino} vacio="No hay expedientes activos." />
        </>)}
      </div>
    </>
  );
}
