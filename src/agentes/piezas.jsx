import React from "react";
import { T } from "../theme.js";

// Piezas pequeñas que comparten los paneles de agentes.

export function Aviso({ tono, children }) {
  const error = tono === "error";
  return (
    <div style={{
      background: error ? T.apoyoTint : T.logradoTint,
      color: error ? T.apoyo : "#047857",
      borderRadius: T.radiusSm, padding: "10px 14px", fontSize: 13, marginBottom: 16, lineHeight: 1.5,
    }}>
      {children}
    </div>
  );
}

export function Etiqueta({ color = T.inkSoft, fondo = T.surfaceSunk, children }) {
  return (
    <span style={{
      fontSize: 11.5, fontWeight: 600, padding: "3px 9px", borderRadius: 999,
      color, background: fondo, whiteSpace: "nowrap",
    }}>
      {children}
    </span>
  );
}

// Texto largo de la IA: respeta saltos de línea y viñetas sin meter un
// intérprete de markdown entero.
export function TextoLargo({ texto, style }) {
  if (!texto) return null;
  return (
    <div style={{ whiteSpace: "pre-wrap", fontSize: 13.5, color: T.ink, lineHeight: 1.6, ...style }}>
      {texto.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "")}
    </div>
  );
}
