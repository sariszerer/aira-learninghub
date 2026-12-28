/**
 * [INPUT]: depende de reglaDe, tarifasQueAplican y dinero de lib/planilla.js
 * [OUTPUT]: exporta MisTarifas: el porcentaje y los precios que le aplican a una terapeuta
 * [POS]: pie de la tarjeta principal de MiQuincena. Cada quien ve lo suyo: la base no le entrega la fila de otra.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React from "react";
import { T } from "../theme.js";
import { reglaDe, tarifasQueAplican, dinero } from "../lib/planilla.js";

export default function MisTarifas({ userId, config, personas }) {
  const regla = reglaDe(userId, config, personas);
  return (
    <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${T.borderSoft}`, fontSize: 12.5, color: T.inkSoft }}>
      <div style={{ marginBottom: 4 }}>Recibes el {regla.porcentaje}%. Por cada una:</div>
      <div style={{ display: "flex", gap: "4px 16px", flexWrap: "wrap" }}>
        {tarifasQueAplican(regla).map((t) => (
          <span key={t.nombre}>{t.nombre} <strong style={{ color: T.ink }}>{dinero(t.monto)}</strong></span>
        ))}
      </div>
    </div>
  );
}
