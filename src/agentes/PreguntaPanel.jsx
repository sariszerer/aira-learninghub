import React, { useEffect, useRef, useState } from "react";
import { SendHorizontal, RotateCcw } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { preguntarAAira } from "../lib/agentes.js";
import { Aviso, TextoLargo } from "./piezas.jsx";

// Chat de dirección. La conversación vive solo en esta pantalla: se pierde al
// salir, y la función tampoco guarda nada. Lo que pregunte dirección no queda
// en ningún historial, que es lo que hace razonable dejarlo abierto a preguntas
// sobre el personal y los expedientes.

const EJEMPLOS = [
  "¿Quién no ha subido nada en los últimos 7 días?",
  "¿Qué expedientes no se han movido en 2 semanas?",
  "¿Cuántas sesiones registró cada especialista este mes?",
];

export default function PreguntaPanel() {
  const esMovil = useEsMovil();
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(null);
  const fin = useRef(null);

  useEffect(() => { fin.current?.scrollIntoView?.({ behavior: "smooth", block: "end" }); }, [mensajes, ocupado]);

  const enviar = async (pregunta) => {
    const t = (pregunta ?? texto).trim();
    if (ocupado) return;
    if (!t) { setError("Escribe tu pregunta."); return; }
    const nuevos = [...mensajes, { role: "user", content: t }];
    setMensajes(nuevos); setTexto(""); setError(null); setOcupado(true);
    try {
      const respuesta = await preguntarAAira(nuevos);
      setMensajes([...nuevos, { role: "assistant", content: respuesta }]);
    } catch (e) { setError(e.message); }
    finally { setOcupado(false); }
  };

  return (
    <>
      <PageHeader
        titulo="Pregunta a AIRA"
        subtitulo="Pregunta con tus palabras quién ha registrado qué. Solo lee los datos: no cambia nada."
        acciones={mensajes.length > 0 && (
          <Btn variant="secondary" icon={RotateCcw} disabled={ocupado} onClick={() => { setMensajes([]); setError(null); }}>
            Nueva conversación
          </Btn>
        )}
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 820 }}>
        {mensajes.length === 0 && (
          <Card style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>Prueba con una de estas</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {EJEMPLOS.map((e) => (
                <button key={e} onClick={() => enviar(e)} disabled={ocupado} style={{
                  textAlign: "left", background: T.brandTint, border: "none", borderRadius: T.radiusSm,
                  padding: "10px 14px", fontSize: 13.5, color: T.ink, cursor: "pointer", fontFamily: T.font,
                }}>{e}</button>
              ))}
            </div>
            <div style={{ fontSize: 12, color: T.inkFaint, marginTop: 12, lineHeight: 1.5 }}>
              Los nombres de los niños no se envían a la IA: ella ve claves y el sistema pone el nombre en la respuesta.
              No ve lo que se escribe en las sesiones.
            </div>
          </Card>
        )}

        {mensajes.map((m, i) => (
          <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start", marginBottom: 12 }}>
            <div style={{
              maxWidth: "88%", padding: "10px 14px", borderRadius: 14,
              background: m.role === "user" ? T.brand : T.surfaceSunk,
              color: m.role === "user" ? "#fff" : T.ink,
            }}>
              {m.role === "user"
                ? <div style={{ whiteSpace: "pre-wrap", fontSize: 13.5, lineHeight: 1.55 }}>{m.content}</div>
                : <TextoLargo texto={m.content} />}
            </div>
          </div>
        ))}
        {ocupado && <div style={{ fontSize: 13, color: T.inkSoft, marginBottom: 12 }}>Consultando los datos…</div>}
        {error && <Aviso tono="error">{error}</Aviso>}
        <div ref={fin} />

        <form onSubmit={(e) => { e.preventDefault(); enviar(); }}
          style={{ display: "flex", gap: 8, alignItems: "flex-end", position: "sticky", bottom: 0, background: T.bg, paddingTop: 8 }}>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={2000}
            placeholder="Escribe tu pregunta…" disabled={ocupado}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
            style={{
              flex: 1, resize: "none", padding: "10px 12px", borderRadius: T.radiusSm, fontFamily: T.font,
              fontSize: 14, border: `1px solid ${T.border}`, background: T.surface, color: T.ink,
            }} />
          <Btn type="submit" icon={SendHorizontal} disabled={ocupado}>Enviar</Btn>
        </form>
      </div>
    </>
  );
}
