/**
 * [INPUT]: depende de ./datos.js, lib/planilla.js, ./DetalleTerapeuta.jsx y ./AjustesPlanilla.jsx
 * [OUTPUT]: exporta PlanillaPanel, el resumen de planilla de administracion
 * [POS]: ruta /planilla (permiso planilla:manage). Cierra la quincena: congela lo completo y cobrado.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Settings } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card, Eyebrow, Table } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useDataStore } from "../store/dataStore.js";
import { hoyEnPanama } from "../lib/actividad.js";
import { fmtDate } from "../lib/format.js";
import {
  quincenaDe, quincenaVecina, resumenPorTerapeuta, lineasParaCerrar, dinero, planillaEnCsv,
} from "../lib/planilla.js";
import { usePlanilla, usePendientesDeAgenda, montoEstimado, enPlanilla } from "./datos.js";
import DetalleTerapeuta from "./DetalleTerapeuta.jsx";
import AjustesPlanilla from "./AjustesPlanilla.jsx";

export default function PlanillaPanel() {
  const esMovil = useEsMovil();
  const users = useDataStore((s) => s.users);
  // La quincena que toca pagar es la que acaba de terminar.
  const [q, setQ] = useState(() => quincenaVecina(quincenaDe(hoyEnPanama()), -1));
  const [abierta, setAbierta] = useState(null);
  const [ajustes, setAjustes] = useState(false);
  const [confirmando, setConfirmando] = useState(null);

  const planilla = usePlanilla();
  const { config, items, personas, planillas, lineas, listo, estado, error, cerrar, reabrir } = planilla;
  const desde = q.desde < config.inicio ? config.inicio : q.desde;
  const antesDeEmpezar = q.hasta < config.inicio;
  const agenda = usePendientesDeAgenda(antesDeEmpezar ? q.hasta : desde, q.hasta);

  const filas = useMemo(() => users
    .map((u) => {
      const r = resumenPorTerapeuta(items, u.id, q.hasta);
      const sinRegistrar = antesDeEmpezar ? [] : agenda.atrasadas.filter((p) => p.specialist_id === u.id);
      return {
        id: u.id, nombre: u.name, enPlanilla: enPlanilla(u, personas), r, sinRegistrar,
        sesiones: r.listas.filter((i) => i.tipo === "sesion").length,
        evaluaciones: r.listas.filter((i) => i.tipo === "evaluacion").length,
        pagar: r.total.lista.monto,
        porCobrar: r.total.porCobrar.monto,
        falta: r.incompletas.length + sinRegistrar.length,
        enRiesgo: r.total.incompleta.monto + sinRegistrar.reduce((t, p) => t + montoEstimado(p.child_id, u.id, planilla), 0),
      };
    })
    .filter((f) => f.enPlanilla), [users, items, q.hasta, agenda.atrasadas, personas, antesDeEmpezar, planilla]);

  const total = (k) => filas.reduce((t, f) => t + f[k], 0);
  const paraCerrar = lineasParaCerrar(items, filas.map((f) => f.id), q.hasta);
  const detalle = filas.find((f) => f.id === abierta);
  const cerradas = [...planillas].sort((a, b) => b.hasta.localeCompare(a.hasta));

  const descargar = () => {
    const csv = planillaEnCsv([
      ["Terapeuta", "Desde", "Hasta", "Sesiones", "Evaluaciones", "A pagar", "Por confirmar cobro", "Pendientes de registrar"],
      ...filas.map((f) => [f.nombre, q.desde, q.hasta, f.sesiones, f.evaluaciones, f.pagar.toFixed(2), f.porCobrar.toFixed(2), f.falta]),
    ]);
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `planilla-${q.desde}_${q.hasta}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columnas = [
    { clave: "nombre", titulo: "Terapeuta", ancho: "1.6fr", celda: (f) => <b>{f.nombre}</b> },
    { clave: "sesiones", titulo: "Sesiones", ancho: "90px" },
    { clave: "evaluaciones", titulo: "Evaluac.", ancho: "90px" },
    { clave: "pagar", titulo: "A pagar", ancho: "110px", celda: (f) => <b>{dinero(f.pagar)}</b> },
    { clave: "porCobrar", titulo: "Sin confirmar", ancho: "120px", celda: (f) => dinero(f.porCobrar) },
    { clave: "falta", titulo: "Sin registrar", ancho: "150px",
      celda: (f) => f.falta ? <span style={{ color: T.apoyo, fontWeight: 600 }}>{f.falta} · {dinero(f.enRiesgo)}</span> : "—" },
  ];

  return (
    <>
      <PageHeader
        titulo="Planilla"
        subtitulo={`Quincena del ${fmtDate(q.desde)} al ${fmtDate(q.hasta)}`}
        acciones={
          <>
            <Btn variant="secondary" icon={ChevronLeft} onClick={() => setQ(quincenaVecina(q, -1))}>Anterior</Btn>
            <Btn variant="secondary" icon={ChevronRight} onClick={() => setQ(quincenaVecina(q, 1))}>Siguiente</Btn>
            <Btn variant="secondary" icon={Download} onClick={descargar}>CSV</Btn>
            <Btn variant="secondary" icon={Settings} onClick={() => setAjustes((v) => !v)}>Ajustes</Btn>
          </>
        }
      />
      <div style={{ padding: paddingPagina(esMovil) }}>
        {estado === "error" && <Card>La planilla todavía no está disponible: {error}</Card>}
        {!listo ? (estado !== "error" && <div style={{ color: T.inkSoft, fontSize: 13 }}>Cargando…</div>) : (
          <>
            {ajustes && <AjustesPlanilla />}
            {antesDeEmpezar && <Card style={{ marginBottom: 14 }}>La planilla empieza el {fmtDate(config.inicio)}. Puedes cambiar la fecha en Ajustes.</Card>}
            {agenda.error && <Card style={{ marginBottom: 14 }}>No se pudo leer la agenda: {agenda.error}</Card>}

            <Card style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", gap: 22, flexWrap: "wrap", alignItems: "center" }}>
                <Cifra valor={dinero(total("pagar"))} etiqueta="a pagar (completo y cobrado)" />
                <Cifra valor={dinero(total("porCobrar"))} etiqueta="falta confirmar el cobro" />
                <Cifra valor={dinero(total("enRiesgo"))} etiqueta={`${total("falta")} sin registrar`} />
                {confirmando === "cerrar" ? (
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 13 }}>Se marcan como pagados {paraCerrar.length} conceptos.</span>
                    <Btn onClick={async () => { if (await cerrar(q.desde, q.hasta, paraCerrar)) setConfirmando(null); }}>Sí, cerrar</Btn>
                    <Btn variant="ghost" onClick={() => setConfirmando(null)}>No</Btn>
                  </div>
                ) : paraCerrar.length > 0 && (
                  <Btn onClick={() => setConfirmando("cerrar")}>Cerrar quincena</Btn>
                )}
              </div>
              {q.hasta >= hoyEnPanama() && (
                <div style={{ fontSize: 12, color: T.proceso, marginTop: 10 }}>Esta quincena aún no termina.</div>
              )}
            </Card>

            <Table columnas={columnas} filas={filas} onFila={(f) => setAbierta(f.id === abierta ? null : f.id)}
              ordenInicial={{ clave: "pagar", dir: "desc" }} vacio="Nadie está en planilla todavía. Actívalos en Ajustes." />
            <div style={{ fontSize: 12, color: T.inkFaint, margin: "8px 0 18px" }}>
              Pulsa una fila para confirmar cobros. Lo que quedó sin pagar de quincenas anteriores también aparece.
            </div>

            {detalle && <DetalleTerapeuta fila={detalle} />}

            {cerradas.length > 0 && (
              <div style={{ marginTop: 24 }}>
                <Eyebrow>Quincenas cerradas</Eyebrow>
                {cerradas.map((p) => (
                  <div key={p.id} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderBottom: `1px solid ${T.borderSoft}`, fontSize: 13.5 }}>
                    <span style={{ flex: 1 }}>{fmtDate(p.desde)} — {fmtDate(p.hasta)} · {lineas.filter((l) => l.planillaId === p.id).length} conceptos</span>
                    <b>{dinero(p.total)}</b>
                    {confirmando === p.id ? (
                      <>
                        <Btn size="sm" variant="danger" onClick={async () => { if (await reabrir(p.id)) setConfirmando(null); }}>Sí, deshacer el pago</Btn>
                        <Btn size="sm" variant="ghost" onClick={() => setConfirmando(null)}>No</Btn>
                      </>
                    ) : (
                      <Btn size="sm" variant="link" onClick={() => setConfirmando(p.id)}>Reabrir</Btn>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

const Cifra = ({ valor, etiqueta }) => (
  <div style={{ flex: "1 1 150px" }}>
    <div style={{ fontSize: 26, fontWeight: 700, color: T.ink, letterSpacing: "-0.02em" }}>{valor}</div>
    <div style={{ fontSize: 12.5, color: T.inkSoft }}>{etiqueta}</div>
  </div>
);
