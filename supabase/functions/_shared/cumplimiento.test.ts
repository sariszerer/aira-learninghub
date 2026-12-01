import { describe, it, expect } from "vitest";
import {
  partesDelTitulo, identificarTerapeuta, identificarNino, sesionesPendientes,
  nivelQueToca, mensajeRecordatorio, diasEntre,
} from "./cumplimiento.ts";
import { numeroWhatsApp, numeroDeJid, numeroDelAviso, textoDelMensaje } from "./telefono.ts";

const equipo = [
  { id: "u-sarita", name: "Sarita Szerer" },
  { id: "u-mavi", name: "María Virginia Sierralta", alias_agenda: ["mavi"] },
  { id: "u-celilia", name: "Celilia Miranda" },
  { id: "u-ingrid", name: "Ingrid Villa" },
  { id: "u-ingrid2", name: "Ingrid Pérez" },
];
const ninos = [
  { id: "c-haim", name: "Haim", last_name: "Cohen", assigned_specialists: ["u-sarita"] },
  { id: "c-asher", name: "Asher", last_name: "Levy", assigned_specialists: ["u-mavi"] },
  { id: "c-david1", name: "David", last_name: "Mizrahi", assigned_specialists: ["u-celilia"] },
  { id: "c-david2", name: "David", last_name: "Btesh", assigned_specialists: ["u-celilia"] },
];

const ev = (id: string, titulo: string, ini: string, extra = {}) => ({
  id, summary: titulo,
  start: { dateTime: ini },
  end: { dateTime: new Date(Date.parse(ini) + 45 * 60_000).toISOString() },
  ...extra,
});

describe("título de la agenda", () => {
  it("parte por guion, raya o barra y normaliza tildes", () => {
    expect(partesDelTitulo("Haim - Sarita")).toEqual(["haim", "sarita"]);
    expect(partesDelTitulo("Asher – Mavi")).toEqual(["asher", "mavi"]);
    expect(partesDelTitulo("José / María Virginia")).toEqual(["jose", "maria virginia"]);
  });

  it("reconoce a la terapeuta por nombre de pila, nombre completo o apodo", () => {
    expect(identificarTerapeuta(["haim", "sarita"], equipo)).toBe("u-sarita");
    expect(identificarTerapeuta(["asher", "mavi"], equipo)).toBe("u-mavi");
    expect(identificarTerapeuta(["asher", "maria virginia"], equipo)).toBe("u-mavi");
  });

  it("no adivina cuando el nombre encaja con dos personas", () => {
    expect(identificarTerapeuta(["haim", "ingrid"], equipo)).toBeNull();
    expect(identificarTerapeuta(["haim", "ingrid villa"], equipo)).toBe("u-ingrid");
  });

  it("no toma al niño por terapeuta (la primera parte se ignora)", () => {
    expect(identificarTerapeuta(["sarita", "haim"], equipo)).toBeNull();
  });

  it("reconoce al niño entre los asignados y no adivina entre homónimos", () => {
    expect(identificarNino("haim", ninos, "u-sarita")).toBe("c-haim");
    expect(identificarNino("david", ninos, "u-celilia")).toBeNull();
    expect(identificarNino("david btesh", ninos, "u-celilia")).toBe("c-david2");
  });
});

describe("sesiones pendientes", () => {
  const ahora = new Date("2026-12-03T23:00:00Z"); // 6 PM en Panamá
  const base = { equipo, ninos, ahora, desde: "2026-11-01" };

  it("marca la cita pasada sin sesión y calcula los días", () => {
    const r = sesionesPendientes({
      ...base, sesiones: [],
      eventos: [ev("e1", "Haim - Sarita", "2026-12-01T15:00:00-05:00")],
    });
    expect(r.pendientes).toEqual([{
      evento_id: "e1", fecha: "2026-12-01", hora: "3:00 PM",
      specialist_id: "u-sarita", child_id: "c-haim", dias: 2,
    }]);
  });

  it("no reclama lo registrado, ni como acompañante", () => {
    const r = sesionesPendientes({
      ...base,
      sesiones: [{ child_id: "c-asher", specialist_id: "u-celilia", con_especialista: "u-mavi", date: "2026-12-02" }],
      eventos: [ev("e2", "Asher - Mavi", "2026-12-02T10:00:00-05:00")],
    });
    expect(r.pendientes).toEqual([]);
  });

  it("ignora canceladas, futuras, de día completo y anteriores al encendido", () => {
    const r = sesionesPendientes({
      ...base, desde: "2026-12-01", sesiones: [],
      eventos: [
        ev("c", "CANCELADA - Haim - Sarita", "2026-12-02T10:00:00-05:00"),
        ev("f", "Haim - Sarita", "2026-12-04T10:00:00-05:00"),
        { id: "d", summary: "Feriado", start: { date: "2026-12-02" }, end: { date: "2026-12-03" } },
        ev("a", "Haim - Sarita", "2026-11-28T10:00:00-05:00"),
      ],
    });
    expect(r.pendientes).toEqual([]);
    expect(r.sinIdentificar).toEqual([]);
  });

  it("lo que no se entiende va a sin identificar, sin recordatorio", () => {
    const r = sesionesPendientes({
      ...base, sesiones: [],
      eventos: [
        ev("x1", "Reunión de equipo", "2026-12-02T10:00:00-05:00"),
        ev("x2", "Haim - Ingrid", "2026-12-02T11:00:00-05:00"),
        ev("x3", "Moisés - Sarita", "2026-12-02T12:00:00-05:00"),
      ],
    });
    expect(r.pendientes).toEqual([]);
    expect(r.sinIdentificar.map((s) => s.evento_id)).toEqual(["x1", "x2", "x3"]);
  });
});

describe("niveles y mensajes", () => {
  it("sube de nivel con los días", () => {
    expect(nivelQueToca(0)).toBe(1);
    expect(nivelQueToca(1)).toBe(1);
    expect(nivelQueToca(2)).toBe(2);
    expect(nivelQueToca(4)).toBe(3);
    expect(nivelQueToca(9)).toBe(3);
    expect(nivelQueToca(-1)).toBeNull();
  });

  it("cuenta días de calendario", () => {
    expect(diasEntre("2026-11-30", "2026-12-02")).toBe(2);
  });

  it("el mensaje no lleva nombres de niños y saluda por el nombre de pila", () => {
    const m = mensajeRecordatorio(2, "María Virginia Sierralta", [{ fecha: "2026-12-01", hora: "3:00 PM" }]);
    expect(m).toMatch(/^Hola María,/);
    expect(m).toContain("3:00 PM");
    expect(m).not.toMatch(/Asher|Haim/);
  });
});

describe("teléfonos de WhatsApp", () => {
  it("normaliza como se escriben en la ficha", () => {
    expect(numeroWhatsApp("+507 6560-9158")).toBe("50765609158");
    expect(numeroWhatsApp("6560 9158")).toBe("50765609158");
    expect(numeroWhatsApp("00507 65609158")).toBe("50765609158");
    expect(numeroWhatsApp("123")).toBeNull();
    expect(numeroWhatsApp(null)).toBeNull();
  });

  it("lee el remitente aunque venga como @lid", () => {
    expect(numeroDeJid("50765609158@s.whatsapp.net")).toBe("50765609158");
    expect(numeroDeJid("120363@g.us")).toBeNull();
    expect(numeroDelAviso({ key: { remoteJid: "8834@lid", remoteJidAlt: "50761234567@s.whatsapp.net" } })).toBe("50761234567");
  });

  it("saca el texto de los tipos de mensaje comunes", () => {
    expect(textoDelMensaje({ conversation: "listo" })).toBe("listo");
    expect(textoDelMensaje({ extendedTextMessage: { text: "ya lo subí" } })).toBe("ya lo subí");
    expect(textoDelMensaje({})).toBeNull();
  });
});

import { seudonimizar } from "./seudonimo.ts";

describe("seudonimizar", () => {
  it("quita nombre y apellidos sin tocar palabras que los contienen", () => {
    expect(seudonimizar("Haim llegó cansado; Mariana (mamá de Haim) dice que Ana duerme mal",
      ["Haim Cohen", "Ana"])).toBe("el niño llegó cansado; Mariana (mamá de el niño) dice que el niño duerme mal");
  });

  it("no le importan tildes ni mayúsculas", () => {
    expect(seudonimizar("JOSÉ trabajó bien con josé y Jose", ["José"])).toBe("el niño trabajó bien con el niño y el niño");
  });

  it("deja el texto igual sin nombres útiles", () => {
    expect(seudonimizar("Trabajó motricidad fina", [null, "", "Li"])).toBe("Trabajó motricidad fina");
    expect(seudonimizar(null, ["Haim"])).toBe("");
  });
});
