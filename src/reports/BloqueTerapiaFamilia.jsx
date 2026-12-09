/**
 * [INPUT]: depende de PROGRESOS_FAMILIA y puntoDePartidaParaFamilia de ../lib/reportes.js; de IndicadorFamilia de ./piezas.jsx
 * [OUTPUT]: exporta BloqueTerapiaFamilia, un bloque editable por terapia del Reporte para la Familia
 * [POS]: pieza de ReporteFamilia. No guarda estado: el reporte padre lo guarda, porque el mensaje de correo/WhatsApp sale del documento entero.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React from "react";
import { T } from "../theme.js";
import { contar } from "../lib/format.js";
import { PROGRESOS_FAMILIA, puntoDePartidaParaFamilia } from "../lib/reportes.js";
import { IndicadorFamilia } from "./piezas.jsx";

// Un bloque por terapia: encabezado con quien la da y cuantas sesiones hubo,
// un resumen que se escribe a mano, y los objetivos con su evolucion.
//
// Cada control lleva no-imprimir y su texto va aparte en solo-impresion: una
// lista desplegable o un campo de texto dentro de un PDF o de un mensaje de WhatsApp es ruido.
// Lo que se imprime y lo que se envia es el texto, no el control.
//
// Un objetivo desmarcado se quita del documento (no-imprimir en toda la fila),
// no solo se oculta: al enviar por WhatsApp tampoco debe viajar.

const estiloCampo = {
  boxSizing: "border-box", padding: "6px 8px", border: `1px dashed ${T.border}`,
  borderRadius: 6, fontFamily: T.font, fontSize: 12, outline: "none",
  background: T.surfaceSunk, color: T.ink,
};

export default function BloqueTerapiaFamilia({ bloque, resumen, onResumen, objetivos, onObjetivo }) {
  const { especialidad, asistidas, especialistas } = bloque;
  const quien = especialistas.map((u) => u.name).join(" · ");

  return (
    <div style={{ marginBottom: 14, breakInside: "avoid", pageBreakInside: "avoid" }}>
      <div style={{ fontWeight: 700, fontSize: 13, color: T.ink }}>{especialidad}</div>
      <div style={{ fontSize: 11, color: T.inkFaint, marginBottom: 6 }}>
        {[quien, asistidas ? `${contar(asistidas, "sesión", "sesiones")} en el período` : null]
          .filter(Boolean).join(" · ")}
      </div>

      <textarea
        className="no-imprimir"
        value={resumen} onChange={(e) => onResumen(e.target.value)} rows={3}
        aria-label={`Resumen de ${especialidad}`}
        placeholder={`Cómo va ${especialidad}, en lenguaje sencillo...`}
        style={{ ...estiloCampo, width: "100%", lineHeight: 1.6, resize: "vertical", marginBottom: 8 }}
      />
      {resumen.trim() && (
        <div className="solo-impresion" style={{ fontSize: 12.5, whiteSpace: "pre-wrap", marginBottom: 8 }}>
          {resumen}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {objetivos.map(({ objetivo: o, incluir, progreso, nota }) => {
          const partida = puntoDePartidaParaFamilia(o);
          const evolucion = partida && partida !== progreso ? `${partida} → ${progreso}` : null;
          return (
            <div
              key={o.id}
              className={incluir ? undefined : "no-imprimir"}
              style={{
                padding: "7px 11px", background: T.surfaceSunk, borderRadius: 7,
                breakInside: "avoid", opacity: incluir ? 1 : 0.55,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14 }}>
                <span style={{ fontSize: 12.5 }}>{o.name}</span>
                <IndicadorFamilia texto={progreso} />
              </div>
              {evolucion && (
                <div style={{ fontSize: 11, color: T.inkSoft, marginTop: 3 }}>Evolución: {evolucion}</div>
              )}
              {nota.trim() && (
                <div className="solo-impresion" style={{ fontSize: 12, marginTop: 4, whiteSpace: "pre-wrap" }}>{nota}</div>
              )}

              <div className="no-imprimir" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                <label style={{ fontSize: 11, color: T.inkSoft, display: "flex", gap: 5, alignItems: "center" }}>
                  <input type="checkbox" checked={incluir} onChange={(e) => onObjetivo(o.id, { incluir: e.target.checked })} />
                  Incluir
                </label>
                <select
                  value={progreso} aria-label={`Progreso de ${o.name}`}
                  onChange={(e) => onObjetivo(o.id, { progreso: e.target.value })}
                  style={estiloCampo}
                >
                  {PROGRESOS_FAMILIA.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <input
                  value={nota} aria-label={`Comentario sobre ${o.name}`}
                  onChange={(e) => onObjetivo(o.id, { nota: e.target.value })}
                  placeholder="Comentario para la familia (opcional)"
                  style={{ ...estiloCampo, flex: "1 1 200px" }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
