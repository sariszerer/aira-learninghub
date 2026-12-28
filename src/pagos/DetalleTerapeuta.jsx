/**
 * [INPUT]: depende de guardarCobros (usePlanillaStore) y de dinero, TIPOS_COBRO de lib/planilla.js
 * [OUTPUT]: exporta DetalleTerapeuta: los conceptos abiertos de una persona, con sus marcas de cobro
 * [POS]: dentro de PlanillaPanel. Es donde administracion confirma que se cobro cada sesion.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React from "react";
import { T, inputStyle } from "../theme.js";
import { Btn, Card } from "../ui/index.js";
import { usePlanillaStore } from "../store/planillaStore.js";
import { fmtDateShort } from "../lib/format.js";
import { dinero, TIPOS_COBRO } from "../lib/planilla.js";

const marcaDe = (i, cambio) => ({
  ref: i.ref, specialistId: i.specialistId, cobrada: i.cobrada, excluida: i.excluida,
  tipoCobro: i.tipoMarcado, ...cambio,
});

export default function DetalleTerapeuta({ fila }) {
  const guardarCobros = usePlanillaStore((s) => s.guardarCobros);
  const { listas, porCobrar, incompletas, excluidas } = fila.r;
  // Una posible duplicada se confirma a mano, mirandola: en bloque se pagaria dos veces.
  const enBloque = porCobrar.filter((i) => !i.avisos.includes("posible duplicada"));
  const abiertos = [...porCobrar, ...listas, ...incompletas, ...excluidas].sort((a, b) => a.fecha.localeCompare(b.fecha));

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        <div style={{ fontWeight: 700 }}>{fila.nombre}</div>
        {enBloque.length > 0 && (
          <Btn size="sm" variant="secondary" onClick={() => guardarCobros(enBloque.map((i) => marcaDe(i, { cobrada: true })))}>
            Marcar {enBloque.length} como cobradas
          </Btn>
        )}
      </div>

      {abiertos.length === 0 && fila.sinRegistrar.length === 0 && (
        <div style={{ fontSize: 13, color: T.inkSoft }}>Nada abierto en esta quincena.</div>
      )}

      {abiertos.map((i) => (
        <div key={i.ref} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderTop: `1px solid ${T.borderSoft}`, fontSize: 13 }}>
          <span style={{ width: 62, color: T.inkSoft }}>{fmtDateShort(i.fecha)}</span>
          <span style={{ flex: "1 1 180px" }}>
            {i.nombreNino}
            {i.falta.length > 0 && <span style={{ color: T.apoyo }}> · falta {i.falta.join(" y ")}</span>}
            {i.avisos.length > 0 && <span style={{ color: T.proceso }}> · {i.avisos.join(" · ")}</span>}
          </span>
          {i.tipo === "evaluacion" ? <span style={{ width: 110 }}>{TIPOS_COBRO.evaluacion}</span> : (
            <select
              aria-label={`Tipo de cobro de ${i.nombreNino}`} value={i.tipoCobro}
              onChange={(e) => guardarCobros([marcaDe(i, { tipoCobro: e.target.value })])}
              style={{ ...inputStyle, width: 110, padding: "4px 6px", fontSize: 12.5 }}
            >
              <option value="paquete">{TIPOS_COBRO.paquete}</option>
              <option value="individual">{TIPOS_COBRO.individual}</option>
            </select>
          )}
          <span style={{ width: 62, textAlign: "right", fontWeight: 700 }}>{dinero(i.monto)}</span>
          <label style={etiqueta}>
            <input type="checkbox" checked={i.cobrada} disabled={i.excluida}
              onChange={(e) => guardarCobros([marcaDe(i, { cobrada: e.target.checked })])} />
            Cobrada
          </label>
          <label style={etiqueta}>
            <input type="checkbox" checked={i.excluida}
              onChange={(e) => guardarCobros([marcaDe(i, { excluida: e.target.checked })])} />
            No se paga
          </label>
        </div>
      ))}

      {fila.sinRegistrar.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 12.5, color: T.apoyo }}>
          En la agenda y sin registrar: {fila.sinRegistrar.map((p) => `${fmtDateShort(p.fecha)} ${p.hora}`).join(", ")}
        </div>
      )}
    </Card>
  );
}

const etiqueta = { display: "flex", gap: 5, alignItems: "center", fontSize: 12, color: T.inkSoft };
