/**
 * [INPUT]: depende de ./datos.js, de lib/planilla.js, de ./RegistroRapido.jsx, ./MisTarifas.jsx y de los stores de sesion y datos
 * [OUTPUT]: exporta MiQuincena, la pantalla de cada terapeuta: cuanto puede ganar y que le falta
 * [POS]: ruta /quincena. Solo muestra lo de quien esta dentro; la vista de todo el equipo es PlanillaPanel.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card, Eyebrow } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useAuthStore } from "../store/authStore.js";
import { useDataStore } from "../store/dataStore.js";
import { hoyEnPanama } from "../lib/actividad.js";
import { fmtDate, fmtDateShort, contar } from "../lib/format.js";
import { quincenaDe, quincenaVecina, diaDePago, resumenPorTerapeuta, pendientesDeExpediente, dinero } from "../lib/planilla.js";
import { usePlanilla, usePendientesDeAgenda, montoEstimado, enPlanilla } from "./datos.js";
import RegistroRapido from "./RegistroRapido.jsx";
import MisTarifas from "./MisTarifas.jsx";

export default function MiQuincena() {
  const esMovil = useEsMovil();
  const navigate = useNavigate();
  const yo = useAuthStore((s) => s.currentUser);
  const children = useDataStore((s) => s.children);
  const documents = useDataStore((s) => s.documents);
  const objectives = useDataStore((s) => s.objectives);
  const [q, setQ] = useState(() => quincenaDe(hoyEnPanama()));
  const [registrando, setRegistrando] = useState(null);

  const planilla = usePlanilla();
  const { config, items, lineas, personas, listo, estado, error } = planilla;
  // Se mira tambien la quincena anterior: lo que quedo sin registrar todavia se
  // puede cobrar.
  const desdeAgenda = [quincenaVecina(q, -1).desde, config.inicio].sort()[1];
  const antesDeEmpezar = q.hasta < config.inicio;
  const agenda = usePendientesDeAgenda(antesDeEmpezar ? q.hasta : desdeAgenda, q.hasta);

  const resumen = useMemo(() => resumenPorTerapeuta(items, yo.id, q.hasta), [items, yo.id, q.hasta]);
  const nino = useMemo(() => new Map(children.map((c) => [c.id, c])), [children]);
  const mias = (lista) => (antesDeEmpezar ? [] : lista.filter((p) => p.specialist_id === yo.id));
  const atrasadas = mias(agenda.atrasadas);
  const agendadas = mias(agenda.agendadas);
  const estimar = (lista) => lista.reduce((t, p) => t + montoEstimado(p.child_id, yo.id, planilla), 0);

  const { lista, porCobrar, incompleta } = resumen.total;
  const completo = lista.monto + porCobrar.monto;
  const porRegistrar = incompleta.monto + estimar(atrasadas);
  const porDar = estimar(agendadas);
  const posible = completo + porRegistrar + porDar;
  const avance = completo + porRegistrar > 0 ? Math.round((completo / (completo + porRegistrar)) * 100) : 100;

  const expedientes = useMemo(() => children
    .filter((c) => c.status !== "inactivo" && (c.assignedSpecialists || []).includes(yo.id))
    .map((c) => ({ child: c, falta: pendientesDeExpediente(c, documents, objectives) }))
    .filter((x) => x.falta.length), [children, documents, objectives, yo.id]);

  const pagos = lineas.filter((l) => l.specialistId === yo.id && l.fecha <= q.hasta && l.fecha >= desdeAgenda);

  const pendientes = [
    ...atrasadas.map((p) => ({
      clave: p.evento_id, childId: p.child_id, fecha: p.fecha, hora: p.hora,
      que: "Sin registrar", monto: montoEstimado(p.child_id, yo.id, planilla), accion: "Registrar",
      abrir: () => setRegistrando({ childId: p.child_id, fecha: p.fecha }),
    })),
    ...resumen.incompletas.map((i) => ({
      clave: i.ref, childId: i.childId, fecha: i.fecha,
      que: `${i.tipo === "evaluacion" ? "Evaluación: falta" : "Falta"} ${i.falta.join(", ")}`,
      monto: i.monto, accion: "Completar",
      abrir: i.tipo === "evaluacion"
        ? () => navigate(`/paciente/${encodeURIComponent(i.childId)}?tab=reportes`)
        : () => setRegistrando({ childId: i.childId, fecha: i.fecha, sesion: i.registro }),
    })),
  ]
    // La agenda o una sesion pueden nombrar a alguien que ya no esta a su vista.
    .filter((p) => nino.has(p.childId))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const enRegistro = registrando && nino.get(registrando.childId);

  return (
    <>
      <PageHeader
        titulo="Mi quincena"
        subtitulo={`Del ${fmtDate(q.desde)} al ${fmtDate(q.hasta)} · se paga el ${fmtDate(diaDePago(q))}`}
        acciones={
          <>
            <Btn variant="secondary" icon={ChevronLeft} onClick={() => setQ(quincenaVecina(q, -1))}>Anterior</Btn>
            <Btn variant="secondary" icon={ChevronRight} onClick={() => setQ(quincenaVecina(q, 1))}>Siguiente</Btn>
          </>
        }
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 820 }}>
        {estado === "error" && <Aviso>La planilla todavía no está disponible: {error}</Aviso>}
        {listo && !enPlanilla(yo, personas) && <Aviso>Tu usuario no está en la planilla por sesión. Si debería, avisa a administración.</Aviso>}
        {listo && antesDeEmpezar && <Aviso>La planilla empieza el {fmtDate(config.inicio)}.</Aviso>}
        {agenda.error && <Aviso>No se pudo leer la agenda, así que puede faltar algo en la lista: {agenda.error}</Aviso>}

        {!listo ? (estado !== "error" && <div style={{ color: T.inkSoft, fontSize: 13 }}>Cargando…</div>) : (
          <>
            <Card style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 13, color: T.inkSoft }}>Esta quincena puedes ganar</div>
              <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.03em", color: T.ink }}>{dinero(posible)}</div>
              <div style={{ height: 10, borderRadius: 999, background: T.surfaceSunk, overflow: "hidden", margin: "10px 0" }}>
                <div style={{ width: `${avance}%`, height: "100%", background: T.logrado }} />
              </div>
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                <Cifra valor={completo} etiqueta="ya registrado" color={T.logrado} />
                <Cifra valor={porRegistrar} etiqueta="esperando que registres" color={porRegistrar ? T.apoyo : T.inkFaint} />
                <Cifra valor={porDar} etiqueta="de citas que vienen" color={T.inkSoft} />
              </div>
              {porCobrar.n > 0 && (
                <div style={{ fontSize: 12, color: T.inkFaint, marginTop: 10 }}>
                  De lo registrado, {dinero(porCobrar.monto)} espera que administración confirme el cobro.
                </div>
              )}
              {enPlanilla(yo, personas) && <MisTarifas userId={yo.id} config={config} personas={personas} />}
            </Card>

            <Eyebrow>{pendientes.length ? `Te falta · ${contar(pendientes.length, "cosa", "cosas")}` : "Te falta"}</Eyebrow>
            {pendientes.length === 0 ? (
              <Card style={{ marginBottom: 22 }}>{agenda.cargando ? "Revisando la agenda…" : "Estás al día. 🎉"}</Card>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 22 }}>
                {pendientes.map((p) => (
                  <Fila key={p.clave}
                    titulo={`${nino.get(p.childId).name} ${nino.get(p.childId).lastName}`}
                    detalle={`${fmtDateShort(p.fecha)}${p.hora ? ` · ${p.hora}` : ""} · ${p.que}`}
                    monto={p.monto}>
                    <Btn size="sm" onClick={p.abrir}>{p.accion}</Btn>
                  </Fila>
                ))}
              </div>
            )}

            {expedientes.length > 0 && (
              <>
                <Eyebrow>Expedientes incompletos</Eyebrow>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 22 }}>
                  {expedientes.map(({ child, falta }) => (
                    <Fila key={child.id} titulo={`${child.name} ${child.lastName}`} detalle={`Falta: ${falta.join(", ")}`}>
                      <Btn size="sm" variant="secondary" onClick={() => navigate(`/paciente/${encodeURIComponent(child.id)}`)}>Abrir</Btn>
                    </Fila>
                  ))}
                </div>
              </>
            )}

            {(resumen.listas.length > 0 || resumen.porCobrar.length > 0 || pagos.length > 0) && (
              <>
                <Eyebrow>Lo que ya cuenta</Eyebrow>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {[...resumen.listas, ...resumen.porCobrar].map((i) => (
                    <Fila key={i.ref} titulo={i.nombreNino} monto={i.monto}
                      detalle={`${fmtDateShort(i.fecha)} · ${i.estado === "lista" ? "listo para pagar" : "falta confirmar el cobro"}`} />
                  ))}
                  {pagos.map((l) => (
                    <Fila key={l.ref} titulo={l.concepto} monto={l.monto} detalle={`${fmtDateShort(l.fecha)} · pagado`} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {enRegistro && (
        <RegistroRapido child={enRegistro} fecha={registrando.fecha} sesion={registrando.sesion} onClose={() => setRegistrando(null)} />
      )}
    </>
  );
}

const Aviso = ({ children }) => (
  <div style={{ padding: "10px 14px", borderRadius: T.radiusSm, background: T.procesoTint, fontSize: 13, marginBottom: 14 }}>{children}</div>
);

const Cifra = ({ valor, etiqueta, color }) => (
  <div style={{ flex: "1 1 130px" }}>
    <div style={{ fontSize: 22, fontWeight: 700, color }}>{dinero(valor)}</div>
    <div style={{ fontSize: 12.5, color: T.inkSoft }}>{etiqueta}</div>
  </div>
);

const Fila = ({ titulo, detalle, monto, children }) => (
  <div style={{
    display: "flex", alignItems: "center", gap: 12, padding: "11px 14px",
    background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusSm,
  }}>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{titulo}</div>
      <div style={{ fontSize: 12.5, color: T.inkSoft }}>{detalle}</div>
    </div>
    {monto != null && <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: "nowrap" }}>{dinero(monto)}</div>}
    {children}
  </div>
);
