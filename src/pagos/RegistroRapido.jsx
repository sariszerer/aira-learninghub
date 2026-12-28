/**
 * [INPUT]: depende de saveSession, updateSession y addObjective de dataStore; de textoRecomendaciones; de Modal, Chip, Btn y SelectorAsistencia de ../ui
 * [OUTPUT]: exporta RegistroRapido: registra o completa una sesion en pasos cortos
 * [POS]: atajo de Mi quincena. No reemplaza a SessionWizard: pide las partes que exige faltaEnSesion, sin fecha ni duracion.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React, { useMemo, useState } from "react";
import { T, inputStyle } from "../theme.js";
import { Btn, Chip, Modal, ModalHeader, SelectorAsistencia } from "../ui/index.js";
import { useAuthStore } from "../store/authStore.js";
import { useDataStore } from "../store/dataStore.js";
import { avisar } from "../store/avisosStore.js";
import { queFalta } from "../lib/validacion.js";
import { fmtDate } from "../lib/format.js";
import { nuevoId } from "../lib/identificador.js";
import { textoRecomendaciones } from "../lib/expediente.js";

export default function RegistroRapido({ child, fecha, sesion, onClose }) {
  const yo = useAuthStore((s) => s.currentUser);
  const sessions = useDataStore((s) => s.sessions);
  const objectives = useDataStore((s) => s.objectives);
  const saveSession = useDataStore((s) => s.saveSession);
  const updateSession = useDataStore((s) => s.updateSession);
  const addObjective = useDataStore((s) => s.addObjective);

  // La ultima que di a este nino: casi siempre se sigue con lo mismo.
  const anterior = useMemo(() => sessions
    .filter((s) => s.childId === child.id && s.specialistId === yo.id && s.id !== sesion?.id && (s.objectivesWorked || []).length)
    .sort((a, b) => b.date.localeCompare(a.date))[0], [sessions, child.id, yo.id, sesion?.id]);

  const disciplinas = useMemo(() => [...new Set(
    [sesion?.specialty, yo.specialty, ...(child.specialties || [])].filter(Boolean),
  )], [sesion?.specialty, yo.specialty, child.specialties]);

  const [asistencia, setAsistencia] = useState(sesion?.attendance || "asistio");
  const [disciplina, setDisciplina] = useState(sesion?.specialty || anterior?.specialty || disciplinas[0] || "");
  const [marcados, setMarcados] = useState(() =>
    (sesion?.objectivesWorked?.length ? sesion.objectivesWorked : anterior?.objectivesWorked || []).map((o) => o.objectiveId));
  const [nuevo, setNuevo] = useState("");
  const [nota, setNota] = useState(sesion?.observation || "");
  const [actividades, setActividades] = useState(() => (sesion?.activities || []).join("\n"));
  const [casa, setCasa] = useState(sesion?.nextSteps || "");
  const recomendaciones = textoRecomendaciones(child);

  const suyos = objectives.filter((o) => o.childId === child.id && (o.status !== "logrado" || marcados.includes(o.id)));
  const vino = asistencia === "asistio";
  const alternar = (id) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  const guardar = async () => {
    const texto = nuevo.trim();
    // Se conserva el estado del objetivo: registrar rapido no puede bajar un
    // "logrado" a "en proceso".
    const elegidos = marcados
      .filter((id) => suyos.some((o) => o.id === id))
      .map((id) => ({ objectiveId: id, status: objectives.find((o) => o.id === id)?.status || "proceso" }));
    const hechas = actividades.split("\n").map((a) => a.trim()).filter(Boolean);
    const falta = queFalta([
      [!!disciplina.trim(), "la terapia"],
      [!vino || elegidos.length > 0 || !!texto, "al menos un objetivo"],
      [!vino || hechas.length > 0, "lo que hicieron"],
      [!vino || !!nota.trim(), "una nota corta"],
      [!vino || !!casa.trim(), "la recomendación para casa"],
    ]);
    if (falta) { avisar.error(falta); return; }
    const objectivesWorked = vino ? elegidos : [];

    if (sesion) {
      if (vino && texto) {
        const obj = { id: nuevoId("obj"), childId: child.id, name: texto, area: disciplina, status: "proceso", specialistId: yo.id, createdDate: sesion.date };
        await addObjective(obj);
        objectivesWorked.push({ objectiveId: obj.id, status: "proceso" });
      }
      await updateSession({
        ...sesion, specialty: disciplina, attendance: asistencia, objectivesWorked, observation: nota.trim(),
        activities: hechas, nextSteps: casa.trim(),
      });
    } else {
      await saveSession({
        childId: child.id, specialistId: yo.id, specialty: disciplina, date: fecha, duration: 45,
        attendance: asistencia, objectivesWorked: vino && texto ? [...objectivesWorked, { objectiveId: "new-0", status: "proceso" }] : objectivesWorked,
        _newObjectiveNames: vino && texto ? [texto] : [],
        activities: hechas, observation: nota.trim(), nextSteps: casa.trim(),
      });
    }
    onClose();
  };

  return (
    <Modal onClose={onClose} width={520}>
      <ModalHeader title={`${child.name} ${child.lastName}`} subtitle={fmtDate(sesion?.date || fecha)} onClose={onClose} />
      <div style={{ padding: 20, maxHeight: "68vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 18 }}>
        <Paso n="1" titulo="¿Vino?">
          <SelectorAsistencia valor={asistencia} onChange={setAsistencia} />
          <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 8 }}>
            Sin asistir, solo se paga si fue un no show («No asistió»). Cancelada o reprogramada no se paga.
          </div>
        </Paso>

        {disciplinas.length > 1 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {disciplinas.map((d) => <Chip key={d} label={d} selected={disciplina === d} onClick={() => setDisciplina(d)} />)}
          </div>
        )}
        {disciplinas.length === 0 && (
          <input value={disciplina} onChange={(e) => setDisciplina(e.target.value)} placeholder="¿Qué terapia fue?" style={estiloCampo} />
        )}

        {vino ? (
          <>
            <Paso n="2" titulo="¿En qué trabajaron?">
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {suyos.map((o) => <Chip key={o.id} label={o.name} selected={marcados.includes(o.id)} onClick={() => alternar(o.id)} />)}
              </div>
              <input value={nuevo} onChange={(e) => setNuevo(e.target.value)}
                placeholder={suyos.length ? "Otro objetivo (opcional)" : "Escribe el objetivo de hoy"}
                style={{ ...estiloCampo, marginTop: 8 }} />
            </Paso>
            <Paso n="3" titulo="¿Qué hicieron?">
              <textarea value={actividades} onChange={(e) => setActividades(e.target.value)} rows={3}
                placeholder={"Una actividad por línea"}
                style={{ ...estiloCampo, resize: "vertical", lineHeight: 1.6 }} />
            </Paso>
            <Paso n="4" titulo="¿Cómo le fue?">
              <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={4}
                placeholder="Dos líneas bastan. Puedes dictarlas con el micrófono del teclado."
                style={{ ...estiloCampo, resize: "vertical", lineHeight: 1.6 }} />
            </Paso>
            <Paso n="5" titulo={recomendaciones.titulo}>
              <textarea value={casa} onChange={(e) => setCasa(e.target.value)} rows={3}
                placeholder={recomendaciones.placeholder}
                style={{ ...estiloCampo, resize: "vertical", lineHeight: 1.6 }} />
            </Paso>
          </>
        ) : (
          <div style={{ fontSize: 13, color: T.inkSoft }}>
            {asistencia === "no_show"
              ? "Queda anotado como no show: se cobra y entra en tu pago."
              : "Queda anotado en el expediente. No entra en tu pago."}
          </div>
        )}
      </div>
      <div style={{ padding: "14px 20px", borderTop: `1px solid ${T.border}`, display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
        <Btn size="lg" onClick={guardar}>Guardar</Btn>
      </div>
    </Modal>
  );
}

const estiloCampo = { ...inputStyle, width: "100%", boxSizing: "border-box" };

function Paso({ n, titulo, children }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontWeight: 700, fontSize: 14.5 }}>
        <span style={{ width: 22, height: 22, borderRadius: 999, background: T.brandTint, color: T.brand, display: "grid", placeItems: "center", fontSize: 12 }}>{n}</span>
        {titulo}
      </div>
      {children}
    </div>
  );
}
