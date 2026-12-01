import React, { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, RefreshCw, Smartphone, LogOut, Send } from "lucide-react";
import { T } from "../theme.js";
import { Btn, Card } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { invocar } from "../lib/funciones.js";
import { Aviso } from "../agentes/piezas.jsx";

// Vincula el WhatsApp del centro (+507 6560-9158) al sistema, como un
// dispositivo más: igual que WhatsApp Web. El teléfono sigue funcionando.
//
// Mientras se muestra el QR se pregunta el estado cada pocos segundos: cuando
// la persona escanea, la pantalla cambia sola a "Conectado" sin recargar.
// El QR caduca a los ~40 segundos; se pide otro solo al pulsar, no en bucle,
// para no dejar el servidor generando códigos si alguien deja la pestaña abierta.

const NUMERO_CENTRO = "+507 6560-9158";
const CADA = 3000;

const ETIQUETA = {
  open: { texto: "Conectado", color: T.logrado, fondo: T.logradoTint },
  connecting: { texto: "Esperando escaneo", color: T.proceso, fondo: T.procesoTint },
  close: { texto: "Desconectado", color: T.apoyo, fondo: T.apoyoTint },
};

export default function ConexionWhatsApp() {
  const esMovil = useEsMovil();
  const [info, setInfo] = useState(null);          // { configurado, estado, numero, nombre }
  const [qr, setQr] = useState(null);
  const [codigo, setCodigo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [error, setError] = useState(null);
  const sondeo = useRef(null);

  const consultar = useCallback(async () => {
    try {
      const r = await invocar("whatsapp-conexion", { accion: "estado" });
      setInfo(r);
      if (r.estado === "open") { setQr(null); setCodigo(null); }
      return r;
    } catch (e) { setError(e.message); return null; }
  }, []);

  useEffect(() => { consultar(); }, [consultar]);

  // Sondeo solo mientras hay un QR o un código en pantalla.
  useEffect(() => {
    if (!qr && !codigo) return undefined;
    sondeo.current = setInterval(consultar, CADA);
    return () => clearInterval(sondeo.current);
  }, [qr, codigo, consultar]);

  const accion = async (nombre, extra = {}) => {
    setOcupado(true); setError(null); setAviso(null);
    try {
      const r = await invocar("whatsapp-conexion", { accion: nombre, ...extra });
      if (nombre === "probar") setAviso(`Mensaje de prueba enviado a +${r.numero}.`);
      else {
        setInfo((i) => ({ ...i, ...r }));
        setQr(r.qr || null);
        setCodigo(r.codigo || null);
      }
    } catch (e) { setError(e.message); }
    finally { setOcupado(false); }
  };

  const estado = info?.estado || "close";
  const et = ETIQUETA[estado] || ETIQUETA.close;

  return (
    <>
      <PageHeader
        titulo="WhatsApp del centro"
        subtitulo={`Conecta ${NUMERO_CENTRO} para que AIRA envíe los recordatorios al equipo.`}
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 760 }}>
        {error && <Aviso tono="error">{error}</Aviso>}
        {aviso && <Aviso tono="ok">{aviso}</Aviso>}

        {info && !info.configurado && (
          <Aviso tono="error">
            El servidor de WhatsApp todavía no está configurado en Supabase (falta WHATSAPP_QR_TOKEN).
          </Aviso>
        )}

        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{
              width: 42, height: 42, borderRadius: 12, background: T.logradoTint,
              display: "grid", placeItems: "center", color: T.logrado, flexShrink: 0,
            }}>
              <MessageCircle size={22} />
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontWeight: 700, color: T.ink }}>
                {estado === "open" ? (info?.nombre || "WhatsApp conectado") : NUMERO_CENTRO}
              </div>
              <div style={{ fontSize: 12.5, color: T.inkSoft }}>
                {estado === "open" && info?.numero ? `+${info.numero}` : "Sesión del sistema en el servidor de AIRA"}
              </div>
            </div>
            <span style={{
              fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 999,
              color: et.color, background: et.fondo,
            }}>
              {info ? et.texto : "Consultando…"}
            </span>
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            {estado !== "open" && (
              <>
                <Btn icon={RefreshCw} disabled={ocupado} onClick={() => accion("conectar")}>
                  {qr ? "Generar otro QR" : "Mostrar QR"}
                </Btn>
                <Btn
                  variant="secondary" icon={Smartphone}
                  disabled={ocupado}
                  onClick={() => accion("conectar", { numero: NUMERO_CENTRO })}
                >
                  Vincular con código
                </Btn>
              </>
            )}
            {estado === "open" && (
              <>
                <Btn variant="secondary" icon={Send} disabled={ocupado} onClick={() => accion("probar")}>
                  Enviarme una prueba
                </Btn>
                <Btn variant="danger" icon={LogOut} disabled={ocupado} onClick={() => accion("desconectar")}>
                  Desconectar
                </Btn>
              </>
            )}
          </div>
        </Card>

        {estado !== "open" && (qr || codigo) && (
          <Card style={{ marginBottom: 16, textAlign: "center" }}>
            {qr && (
              <img
                src={qr}
                alt="Código QR para vincular WhatsApp"
                style={{ width: 264, height: 264, maxWidth: "100%", imageRendering: "pixelated" }}
              />
            )}
            {codigo && (
              <div style={{ marginTop: qr ? 14 : 0 }}>
                <div style={{ fontSize: 12.5, color: T.inkSoft, marginBottom: 6 }}>Código de vinculación</div>
                <div style={{
                  fontFamily: "ui-monospace, Menlo, monospace", fontSize: 28, fontWeight: 700,
                  letterSpacing: "0.18em", color: T.ink,
                }}>
                  {codigo}
                </div>
              </div>
            )}
            <div style={{ fontSize: 12, color: T.inkFaint, marginTop: 10 }}>
              Esta pantalla se actualiza sola en cuanto el teléfono se vincule.
            </div>
          </Card>
        )}

        <Card>
          <div style={{ fontWeight: 700, color: T.ink, marginBottom: 8 }}>Cómo vincular</div>
          <ol style={{ margin: 0, paddingLeft: 20, color: T.inkSoft, fontSize: 13.5, lineHeight: 1.7 }}>
            <li>En el teléfono del {NUMERO_CENTRO}, abre WhatsApp Business.</li>
            <li>Ve a <b>Ajustes → Dispositivos vinculados → Vincular un dispositivo</b>.</li>
            <li>Escanea el QR de esta pantalla. Si prefieres, toca <b>Vincular con el número de teléfono</b> y escribe el código.</li>
            <li>Cuando diga <b>Conectado</b>, pulsa <b>Enviarme una prueba</b> (llega al teléfono de tu ficha).</li>
          </ol>
          <div style={{ fontSize: 12, color: T.inkFaint, marginTop: 12, lineHeight: 1.55 }}>
            El sistema solo lee los mensajes del equipo (personas con teléfono en su ficha y que aceptaron
            los avisos). Lo que escriben las familias no se guarda. Mantén el teléfono con internet:
            si pasa más de 14 días sin conexión, WhatsApp cierra la sesión vinculada.
          </div>
        </Card>
      </div>
    </>
  );
}
