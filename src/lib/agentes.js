// Datos de los agentes: recordatorios, sugerencias clínicas, oportunidades y
// contenido. Lectura y decisiones van directas a la base (RLS decide quién ve
// qué); lo que hace trabajar a un agente pasa por su Edge Function (invocar).
//
// Vive aparte de supabase.js/dataStore porque nada de esto se carga al entrar:
// cada panel pide lo suyo al abrirse.

import { supabase } from "../supabase.js";
import { invocar } from "./funciones.js";

const comprobar = ({ data, error }) => { if (error) throw error; return data; };

// ── Cumplimiento ─────────────────────────────────────────────────────────
export const leerConfig = async (clave) =>
  comprobar(await supabase.from("agente_config").select("valor").eq("clave", clave).maybeSingle())?.valor ?? null;

export const guardarConfig = async (clave, valor, userId) =>
  comprobar(await supabase.from("agente_config")
    .update({ valor, updated_at: new Date().toISOString(), updated_by: userId })
    .eq("clave", clave).select("clave"));

export const leerRecordatorios = async (dias = 30) =>
  comprobar(await supabase.from("recordatorios").select("*")
    .gte("fecha", new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10))
    .order("created_at", { ascending: false }).limit(500));

export const revisarCumplimiento = (simular = true) => invocar("recordatorios", { simular });

// ── Sugerencias clínicas ─────────────────────────────────────────────────
export const leerSugerencias = async ({ childId, estado } = {}) => {
  let q = supabase.from("sugerencias_clinicas").select("*").order("created_at", { ascending: false });
  if (childId) q = q.eq("child_id", childId);
  if (estado) q = q.eq("estado", estado);
  return comprobar(await q.limit(300));
};

export const pedirSugerencias = (childId) => invocar("sugerencias", { child_id: childId });

export const decidirSugerencia = async (id, cambios, userId) =>
  comprobar(await supabase.from("sugerencias_clinicas")
    .update({ ...cambios, decidido_por: userId, decidido_at: new Date().toISOString() })
    .eq("id", id).select("*").single());

// ── Oportunidades ────────────────────────────────────────────────────────
export const leerOportunidades = async () =>
  comprobar(await supabase.from("oportunidades").select("*").order("created_at", { ascending: false }).limit(300));

export const buscarOportunidades = (enfoque) => invocar("oportunidades", { enfoque });

export const actualizarOportunidad = async (id, cambios) =>
  comprobar(await supabase.from("oportunidades")
    .update({ ...cambios, updated_at: new Date().toISOString() }).eq("id", id).select("*").single());

export const crearOportunidad = async (o) =>
  comprobar(await supabase.from("oportunidades").insert({ ...o, origen: "manual" }).select("*").single());

// ── Contenido ────────────────────────────────────────────────────────────
export const leerContenidos = async () =>
  comprobar(await supabase.from("contenidos")
    .select("id, titulo, modo, fuente_url, tema, resumen, ideas, adaptacion, conexion_cd, fuentes, estado, error, created_at")
    .order("created_at", { ascending: false }).limit(200));

export const crearContenido = (entrada) => invocar("contenido", entrada);

export const actualizarContenido = async (id, cambios) =>
  comprobar(await supabase.from("contenidos")
    .update({ ...cambios, updated_at: new Date().toISOString() }).eq("id", id).select("id"));

// ── Pregunta a AIRA (chat de dirección) ─────────────────────────────────
// Manda la conversación entera (la función no guarda nada) y devuelve el texto
// de la respuesta, ya con los nombres de los niños puestos.
export const preguntarAAira = async (mensajes) => (await invocar("preguntar", { mensajes })).respuesta;
