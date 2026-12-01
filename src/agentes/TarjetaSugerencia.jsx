import React, { useState } from "react";
import { Check, X, Undo2 } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card } from "../ui/index.js";
import { nuevoId } from "../lib/identificador.js";
import { decidirSugerencia } from "../lib/agentes.js";
import { useDataStore } from "../store/dataStore.js";
import { useAuthStore } from "../store/authStore.js";
import { can } from "../permissions.js";
import { Etiqueta } from "./piezas.jsx";

// Una sugerencia de la IA y sus dos decisiones.
//
// "Incluir en el plan" la convierte en un objetivo del niño por el mismo camino
// que la pestaña Objetivos (addObjective), a nombre de quien decide: es esa
// persona quien la hace suya. Las sugerencias que no son objetivos (estrategia,
// pauta para la familia…) también entran como objetivo, con el detalle como
// metodología, porque el plan del niño son sus objetivos.

const TIPO = {
  objetivo: "Objetivo", estrategia: "Estrategia", familia: "Para la familia",
  evaluacion: "Evaluación", derivacion: "Derivación",
};
const PRIORIDAD = {
  alta: { color: T.apoyo, fondo: T.apoyoTint },
  media: { color: "#B45309", fondo: T.procesoTint },
  baja: { color: T.inkSoft, fondo: T.surfaceSunk },
};
const HOY = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Panama" });

export default function TarjetaSugerencia({ sugerencia, nombreNino, onCambio }) {
  const currentUser = useAuthStore((s) => s.currentUser);
  const addObjective = useDataStore((s) => s.addObjective);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(null);
  const s = sugerencia;
  const puedeDecidir = can(currentUser, "objective:create");

  const decidir = async (cambios, antes) => {
    setOcupado(true); setError(null);
    try {
      if (antes) await antes();
      const fila = await decidirSugerencia(s.id, cambios, currentUser.id);
      onCambio?.(fila);
    } catch (e) { setError(e.message); }
    finally { setOcupado(false); }
  };

  const incluir = () => {
    const id = nuevoId("o");
    return decidir({ estado: "incluida", objective_id: id }, () => addObjective({
      id, childId: s.child_id, specialistId: currentUser.id, name: s.titulo,
      area: s.area || "General", status: "proceso", createdDate: HOY(),
      methodology: s.detalle,
    }));
  };

  const p = PRIORIDAD[s.prioridad] || PRIORIDAD.media;
  return (
    <Card style={{ marginBottom: 12, opacity: s.estado === "descartada" ? 0.6 : 1 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
        <Etiqueta color={T.brand} fondo={T.brandTint}>{TIPO[s.tipo] || s.tipo}</Etiqueta>
        {s.area && <Etiqueta>{s.area}</Etiqueta>}
        <Etiqueta color={p.color} fondo={p.fondo}>Prioridad {s.prioridad}</Etiqueta>
        {nombreNino && <span style={{ fontSize: 12.5, color: T.inkSoft, marginLeft: 4 }}>· {nombreNino}</span>}
        {s.estado !== "pendiente" && (
          <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, color: s.estado === "incluida" ? T.logrado : T.inkFaint }}>
            {s.estado === "incluida" ? "Incluida en el plan" : "Descartada"}
          </span>
        )}
      </div>
      <div style={{ fontWeight: 700, color: T.ink, fontSize: 14.5, marginBottom: 6 }}>{s.titulo}</div>
      <div style={{ fontSize: 13.5, color: T.ink, lineHeight: 1.55 }}>{s.detalle}</div>
      {s.fundamento && (
        <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 8, lineHeight: 1.5 }}>
          <b>Por qué:</b> {s.fundamento}
        </div>
      )}
      {error && <div style={{ color: T.apoyo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      {puedeDecidir && (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          {s.estado === "pendiente" && (
            <>
              <Btn size="sm" icon={Check} disabled={ocupado} onClick={incluir}>Incluir en el plan</Btn>
              <Btn size="sm" variant="secondary" icon={X} disabled={ocupado}
                onClick={() => decidir({ estado: "descartada" })}>Descartar</Btn>
            </>
          )}
          {s.estado === "descartada" && (
            <Btn size="sm" variant="link" icon={Undo2} disabled={ocupado}
              onClick={() => decidir({ estado: "pendiente" })}>Recuperar</Btn>
          )}
        </div>
      )}
    </Card>
  );
}
