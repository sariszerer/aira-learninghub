/**
 * [INPUT]: depende de ./datos.js y resumenPorTerapeuta de lib/planilla.js
 * [OUTPUT]: exporta AvisoQuincena: la tarjeta del inicio que llama a onVer
 * [POS]: dentro de SpecialistHome. Si la planilla no esta disponible no pinta nada: el inicio no depende de ella.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React from "react";
import { Wallet } from "lucide-react";
import { T } from "../theme.js";
import { useAuthStore } from "../store/authStore.js";
import { hoyEnPanama } from "../lib/actividad.js";
import { quincenaDe, resumenPorTerapeuta, dinero } from "../lib/planilla.js";
import { usePlanilla, enPlanilla } from "./datos.js";

export default function AvisoQuincena({ onVer }) {
  const yo = useAuthStore((s) => s.currentUser);
  const { items, personas, listo } = usePlanilla();
  if (!listo || !enPlanilla(yo, personas)) return null;

  const { total } = resumenPorTerapeuta(items, yo.id, quincenaDe(hoyEnPanama()).hasta);
  return (
    <button
      type="button" onClick={onVer}
      style={{
        display: "flex", alignItems: "center", gap: 14, width: "100%", textAlign: "left",
        padding: "14px 16px", marginBottom: 20, cursor: "pointer", fontFamily: T.font,
        background: T.brandTint, border: `1px solid ${T.brand}33`, borderRadius: T.radius,
      }}
    >
      <Wallet size={22} color={T.brand} />
      <span style={{ flex: 1 }}>
        <span style={{ display: "block", fontWeight: 700, fontSize: 15, color: T.ink }}>
          Mi quincena: {dinero(total.lista.monto + total.porCobrar.monto)} registrado
        </span>
        <span style={{ display: "block", fontSize: 13, color: T.inkSoft }}>
          Toca para ver cuánto puedes ganar y qué te falta por registrar.
        </span>
      </span>
    </button>
  );
}
