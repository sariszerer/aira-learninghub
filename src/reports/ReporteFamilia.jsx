import React, { useMemo, useRef, useState } from "react";
import { Mail, MessageCircle } from "lucide-react";
import { T, TODAY } from "../theme.js";
import { contar, fmtDate } from "../lib/format.js";
import {
  resumenAsistencia, progresoParaFamilia, logrosDestacados, bloquesPorEspecialidad,
  sesionesEnRango, textoRango, especialidadesDelPaciente, especialistasQueAtendieron,
} from "../lib/reportes.js";
import { Btn } from "../ui/index.js";
import DocumentoAira, { CONTACTO_AIRA, lineaDeContacto } from "./DocumentoAira.jsx";
import BloqueFirma from "./BloqueFirma.jsx";
import VisorReporte from "./VisorReporte.jsx";
import FiltrosReporte from "./FiltrosReporte.jsx";
import { SeccionDoc, SinDato, ListaDoc } from "./piezas.jsx";
import BloqueTerapiaFamilia from "./BloqueTerapiaFamilia.jsx";

// Reporte para Padres — seccion 3 de Formatos_Reportes_AIRA.docx.
//
// El documento trae una lista de "Que NO debe incluir" y aqui se cumple por
// construccion, no por cuidado al redactar:
//   · sin diagnosticos ni terminologia tecnica — no se muestran area clinica,
//     estado interno (logrado/proceso/apoyo) ni metodologia;
//   · sin comparaciones con otros ninos — nada del reporte mira a otro paciente;
//   · sin puntuaciones ni escalas sin traducir — el nivel GAS no se imprime
//     nunca, solo su traduccion a Logrado / En progreso / Iniciando.
//
// "Extension: 1-2 paginas". Por eso cada terapia ofrece marcados sus cuatro
// primeros objetivos (el resto queda a un clic) y los logros se limitan a tres:
// es la diferencia entre algo que una familia lee y un volcado del expediente.
//
// "Como le fue" va por terapia, con un resumen y la evolucion de cada objetivo,
// y todo se puede corregir a mano antes de enviar: lo que se edita aqui es lo
// que sale en el documento y en el mensaje.

const MAX_OBJETIVOS = 4;
const MAX_LOGROS = 3;

export default function ReporteFamilia({
  child, sessions, objectives, users, parentReports, currentUser, onClose, onGenerated,
}) {
  const ultimoReporte = useMemo(() => {
    const mios = (parentReports || []).filter((r) => r.childId === child.id)
      .sort((a, b) => (b.toDate || "").localeCompare(a.toDate || ""));
    return mios[0] || null;
  }, [parentReports, child.id]);

  const [desde, setDesde] = useState(ultimoReporte?.toDate || child.admissionDate || "");
  const [hasta, setHasta] = useState(TODAY);
  const [enQueTrabajamos, setEnQueTrabajamos] = useState("");
  const [recomendaciones, setRecomendaciones] = useState("");
  const [proximosPasos, setProximosPasos] = useState("");
  // Lo que la persona corrigio. Lo que no toco se sigue calculando, asi cambiar
  // las fechas actualiza el borrador sin pisar lo que ya escribio.
  // "Todas" o una sola disciplina. Con una elegida, sesiones, objetivos, logros,
  // asistencia y firma se calculan solo con ella: es un reporte de una terapia,
  // breve, no el de toda la familia de terapias recortado.
  const [especialidad, setEspecialidad] = useState("Todas");
  const [resumenes, setResumenes] = useState({});
  const [ediciones, setEdiciones] = useState({});

  // Las disciplinas se toman de lo registrado y no de children.specialties,
  // que se desactualiza (ver especialidadesDelPaciente).
  const especialidades = useMemo(
    () => especialidadesDelPaciente(child, sessions, objectives),
    [child, sessions, objectives]
  );

  const sesiones = useMemo(() => {
    const enRango = sesionesEnRango(sessions, child.id, desde, hasta);
    return especialidad === "Todas" ? enRango : enRango.filter((s) => s.specialty === especialidad);
  }, [sessions, child.id, desde, hasta, especialidad]);

  const objetivos = useMemo(() => {
    const delNino = objectives.filter((o) => o.childId === child.id);
    return especialidad === "Todas" ? delNino : delNino.filter((o) => o.area === especialidad);
  }, [objectives, child.id, especialidad]);

  const bloques = useMemo(
    () => bloquesPorEspecialidad(child, sesiones, objetivos, users),
    [child, sesiones, objetivos, users]
  );

  // Cada bloque con lo que se ve: su resumen (el escrito o un borrador) y sus
  // objetivos con progreso, comentario y si entran en el documento.
  const vistas = useMemo(() => bloques.map((b) => {
    const objs = b.objetivos.map((o, i) => {
      const e = ediciones[o.id] || {};
      return {
        objetivo: o,
        incluir: e.incluir ?? i < MAX_OBJETIVOS,
        progreso: e.progreso ?? progresoParaFamilia(o),
        nota: e.nota ?? "",
      };
    });
    const incluidos = objs.filter((x) => x.incluir).map((x) => x.objetivo.name);
    const quien = b.especialistas.map((u) => u.name).join(" y ");
    const borrador = [
      b.asistidas ? `En ${b.especialidad} tuvimos ${contar(b.asistidas, "sesión", "sesiones")}${quien ? ` con ${quien}` : ""}.` : "",
      incluidos.length ? `Trabajamos en: ${incluidos.join("; ")}.` : "",
    ].filter(Boolean).join(" ");
    return { bloque: b, resumen: resumenes[b.especialidad] ?? borrador, objetivos: objs };
  }), [bloques, ediciones, resumenes]);

  const editarObjetivo = (id, cambio) => setEdiciones((p) => ({ ...p, [id]: { ...p[id], ...cambio } }));

  const logros = useMemo(
    () => logrosDestacados(objetivos, sesiones).slice(0, MAX_LOGROS),
    [objetivos, sesiones]
  );

  const asistencia = useMemo(() => resumenAsistencia(sesiones), [sesiones]);
  const contacto = child.parentContact || {};
  // Quien atiende, no quien genera. Antes salia currentUser y un reporte de una
  // paciente de Neyma hecho por la direccion iba firmado por la direccion.
  // Si en el periodo no hay sesiones se cae a los asignados de la ficha, que es
  // lo mas cercano a "quien lleva el caso" cuando aun no hay historial.
  const queAtienden = useMemo(() => {
    const desdeSesiones = especialistasQueAtendieron(sesiones, users);
    if (desdeSesiones.length) return desdeSesiones;
    return (child.assignedSpecialists || []).map((id) => users.find((u) => u.id === id)).filter(Boolean);
  }, [sesiones, users, child.assignedSpecialists]);

  const refDocumento = useRef(null);

  // El mensaje sale del DOCUMENTO, no de una composicion aparte.
  //
  // Antes habia dos redacciones — la que se veia y la que se enviaba — y en
  // cuanto se pudo corregir el documento a mano dejaron de coincidir: la
  // familia habria recibido el texto sin las correcciones. Se clona el nodo,
  // se le quitan los controles y la rejilla de datos, y se lee el resto.
  const mensajeDelDocumento = () => {
    const doc = refDocumento.current;
    if (!doc) return textoBase;
    const copia = doc.cloneNode(true);
    copia.querySelectorAll(".no-imprimir, .no-mensaje").forEach((n) => n.remove());
    const cuerpo = copia.innerText.replace(/\n{3,}/g, "\n\n").trim();
    const pie = lineaDeContacto();
    return `${cuerpo}\n\n${pie}`;
  };

  // Respaldo por si el documento aun no esta montado.
  const textoBase = useMemo(() => {
    const l = [];
    l.push(`Reporte para la Familia — ${child.name} ${child.lastName}`);
    l.push(`${CONTACTO_AIRA.nombre} · ${textoRango(desde, hasta)}`);
    l.push("");
    l.push(contacto.name ? `Hola ${contacto.name}:` : "Hola:");
    l.push("");
    if (enQueTrabajamos.trim()) { l.push("En qué trabajamos este período:"); l.push(enQueTrabajamos.trim()); l.push(""); }
    vistas.forEach((v) => {
      const incl = v.objetivos.filter((x) => x.incluir);
      if (!v.resumen.trim() && !incl.length) return;
      l.push(`${v.bloque.especialidad}:`);
      if (v.resumen.trim()) l.push(v.resumen.trim());
      incl.forEach((x) => l.push(`• ${x.objetivo.name} — ${x.progreso}${x.nota.trim() ? `. ${x.nota.trim()}` : ""}`));
      l.push("");
    });
    if (logros.length) {
      l.push("Logros para celebrar:");
      logros.forEach((o) => l.push(`• ${o.name}`));
      l.push("");
    }
    if (recomendaciones.trim()) { l.push("Recomendaciones para casa:"); l.push(recomendaciones.trim()); l.push(""); }
    if (proximosPasos.trim()) { l.push("Próximos pasos:"); l.push(proximosPasos.trim()); l.push(""); }
    if (asistencia.asistidas) l.push(`Gracias por acompañar el proceso: ${child.name} asistió a ${contar(asistencia.asistidas, "sesión", "sesiones")} en este período.`);
    l.push("");
    l.push("Cualquier duda, con gusto la conversamos en la próxima sesión.");
    l.push(lineaDeContacto());
    return l.join("\n");
  }, [child, desde, hasta, contacto.name, enQueTrabajamos, vistas, logros, recomendaciones, proximosPasos, asistencia.asistidas]);

  const registrar = () => onGenerated?.({
    childId: child.id, generatedDate: TODAY,
    fromDate: desde || child.admissionDate || TODAY, toDate: hasta || TODAY,
    sessionCount: sesiones.length,
  });

  const enviar = (canal) => {
    const texto = mensajeDelDocumento();
    if (canal === "email") {
      const asunto = encodeURIComponent(`Reporte de progreso — ${child.name} ${child.lastName}`);
      window.open(`mailto:${contacto.email || ""}?subject=${asunto}&body=${encodeURIComponent(texto)}`, "_blank");
    } else {
      const tel = (contacto.phone || "").replace(/\D/g, "");
      window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, "_blank");
    }
    registrar();
  };

  return (
    <VisorReporte
      titulo="Reporte para la Familia"
      onClose={onClose}
      refDocumento={refDocumento}
      acciones={
        <>
          <Btn variant="secondary" icon={Mail} onClick={() => enviar("email")}>Correo</Btn>
          <Btn variant="secondary" icon={MessageCircle} onClick={() => enviar("whatsapp")}>WhatsApp</Btn>
        </>
      }
    >
      <FiltrosReporte
        desde={desde} setDesde={setDesde}
        hasta={hasta} setHasta={setHasta}
        minDate={child.admissionDate}
        especialidad={especialidad} setEspecialidad={setEspecialidad}
        especialidades={especialidades}
        extra={
          <span style={{ fontSize: 11, color: T.inkFaint }}>
            {ultimoReporte
              ? `Último reporte enviado: ${fmtDate(ultimoReporte.generatedDate)}`
              : "Es el primer reporte para esta familia"}
          </span>
        }
      />

      <DocumentoAira
        titulo="Reporte para la Familia"
        subtitulo={`${child.name} ${child.lastName}`}
        meta={[
          { etiqueta: "Período", valor: textoRango(desde, hasta) },
          { etiqueta: "Especialidad", valor: especialidad === "Todas" ? especialidades.join(", ") : especialidad },
          { etiqueta: queAtienden.length > 1 ? "Especialistas" : "Especialista",
            valor: queAtienden.map((u) => u.name).join(" · ") },
          { etiqueta: "Fecha", valor: fmtDate(TODAY) },
        ]}
      >
        <p style={{ fontSize: 13.5, margin: "0 0 16px" }}>
          {contacto.name ? `Hola ${contacto.name}:` : "Hola:"} queremos compartirles cómo
          ha ido {child.name} en este período.
        </p>

        <SeccionDoc titulo="¿En qué trabajamos este período?" omitirEnImpresion={!enQueTrabajamos.trim()}>
          <Redaccion
            valor={enQueTrabajamos} onChange={setEnQueTrabajamos}
            placeholder="En lenguaje sencillo y positivo: qué áreas y actividades se trabajaron..."
          />
        </SeccionDoc>

        <SeccionDoc
          titulo="Cómo le fue"
          nota="Una terapia por bloque. Puedes editar el resumen, el progreso y los comentarios, o quitar un objetivo."
        >
          {vistas.length === 0 ? (
            <SinDato>Todavía no hay terapias ni objetivos para compartir con la familia.</SinDato>
          ) : vistas.map((v) => (
            <BloqueTerapiaFamilia
              key={v.bloque.especialidad}
              bloque={v.bloque} resumen={v.resumen} objetivos={v.objetivos}
              onResumen={(t) => setResumenes((p) => ({ ...p, [v.bloque.especialidad]: t }))}
              onObjetivo={editarObjetivo}
            />
          ))}
        </SeccionDoc>

        <SeccionDoc titulo="Logros para celebrar">
          <ListaDoc
            items={logros.map((o) => o.name)}
            vacio="Seguimos trabajando: en el próximo reporte les contamos los avances."
          />
        </SeccionDoc>

        <SeccionDoc titulo="Recomendaciones para casa" omitirEnImpresion={!recomendaciones.trim()}>
          <Redaccion
            valor={recomendaciones} onChange={setRecomendaciones}
            placeholder="De 3 a 5 sugerencias prácticas que la familia pueda aplicar..."
          />
        </SeccionDoc>

        <SeccionDoc titulo="Próximos pasos" omitirEnImpresion={!proximosPasos.trim()}>
          <Redaccion
            valor={proximosPasos} onChange={setProximosPasos}
            placeholder="En qué nos vamos a enfocar el siguiente período..."
          />
        </SeccionDoc>

        {asistencia.asistidas > 0 && (
          <SeccionDoc titulo="Asistencia">
            <p style={{ margin: 0, fontSize: 12.5 }}>
              Gracias por acompañar el proceso: {child.name} asistió
              a <b>{contar(asistencia.asistidas, "sesión", "sesiones")}</b> en
              este período. La constancia es buena parte del avance.
            </p>
          </SeccionDoc>
        )}

        <div style={{
          marginTop: 18, padding: "12px 14px", borderRadius: 8,
          background: T.brandTint, fontSize: 12.5, lineHeight: 1.6,
        }}>
          Si tienen cualquier duda sobre este reporte o quieren conversar sobre el
          proceso de {child.name}, escríbannos o coméntenlo en la próxima sesión.
          Nos encanta que nos pregunten.
        </div>

        {/* Firma quien atiende, no quien genera: el mismo criterio que ya rige
            el encabezado de este reporte. */}
        <BloqueFirma
          responsable={queAtienden[0] || null}
          datos={[{ etiqueta: "Especialidad", valor: queAtienden[0]?.specialty }]}
        />
      </DocumentoAira>
    </VisorReporte>
  );
}

function Redaccion({ valor, onChange, placeholder }) {
  return (
    <>
      <textarea
        className="no-imprimir"
        value={valor} onChange={(e) => onChange(e.target.value)} rows={3} placeholder={placeholder}
        style={{
          width: "100%", boxSizing: "border-box", padding: "8px 10px",
          border: `1px dashed ${T.border}`, borderRadius: 6, resize: "vertical",
          fontFamily: T.font, fontSize: 12.5, lineHeight: 1.6, outline: "none",
          background: T.surfaceSunk, color: T.ink,
        }}
      />
      {valor.trim() && (
        <div className="solo-impresion" style={{ fontSize: 12.5, whiteSpace: "pre-wrap" }}>{valor}</div>
      )}
    </>
  );
}
