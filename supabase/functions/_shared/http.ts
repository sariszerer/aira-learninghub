// Lo que comparten las funciones que llama el navegador: CORS, respuestas JSON
// y la comprobación de quién llama.
//
// Las funciones anteriores (calendario, crear-especialista…) repiten esto cada
// una a su manera. Las de WhatsApp y los agentes lo toman de aquí para que la
// regla de autorización sea UNA: token de sesión válido + permiso del catálogo,
// preguntado a la base con has_perm, igual que RLS.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

// Un fallo que ya trae el código HTTP y el mensaje para la persona. Se lanza
// desde cualquier punto y el manejador de cada función lo convierte en json().
export class ErrorHttp extends Error {
  constructor(public status: number, mensaje: string) {
    super(mensaje);
  }
}

// Cliente con service_role: salta RLS. Solo para lo que la persona no puede
// hacer por sí misma (leer avisos de WhatsApp, guardar lo que produce un agente).
export function clienteServicio(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

export type Perfil = { id: string; name: string; telefono: string | null; role: string };

// Verifica la sesión y el permiso. Devuelve el perfil y un cliente que actúa
// COMO esa persona (RLS aplica): lo que lea con él es lo que ella puede ver.
export async function exigirPermiso(req: Request, permiso: string) {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) throw new ErrorHttp(401, "Falta el token de sesión");

  const comoUsuario = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  // El token va explícito: getUser() sin argumento busca una sesión guardada
  // en el cliente, y en una función edge no hay ninguna.
  const token = authHeader.slice("Bearer ".length);
  const { data: sesion, error } = await comoUsuario.auth.getUser(token);
  if (error || !sesion?.user) throw new ErrorHttp(401, "Sesión inválida");

  const { data: puede } = await comoUsuario.rpc("has_perm", { p: permiso });
  if (!puede) throw new ErrorHttp(403, "No tienes permiso para esto");

  const { data: perfil } = await comoUsuario
    .from("users")
    .select("id, name, telefono, role")
    .eq("auth_id", sesion.user.id)
    .single();
  if (!perfil) throw new ErrorHttp(403, "No tienes permiso para esto");

  return { perfil: perfil as Perfil, comoUsuario };
}

// Envoltorio común: OPTIONS, solo POST, cuerpo JSON y errores a json().
export function servir(manejar: (req: Request, cuerpo: Record<string, unknown>) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
    try {
      const cuerpo = await req.json().catch(() => ({}));
      return await manejar(req, cuerpo ?? {});
    } catch (e) {
      if (e instanceof ErrorHttp) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: (e as Error).message || "Error inesperado" }, 500);
    }
  });
}

// ¿La llamada viene del cron de la base (pg_cron + pg_net)? Lleva la cabecera
// x-aira-cron con AIRA_CRON_TOKEN; las funciones que corren solas la aceptan en
// lugar de una sesión de usuario.
export function esCron(req: Request) {
  const esperado = Deno.env.get("AIRA_CRON_TOKEN") ?? "";
  const recibido = req.headers.get("x-aira-cron") ?? "";
  if (!esperado || recibido.length !== esperado.length) return false;
  let d = 0;
  for (let i = 0; i < esperado.length; i++) d |= esperado.charCodeAt(i) ^ recibido.charCodeAt(i);
  return d === 0;
}

// Trabajo que sigue después de responder (búsquedas largas de los agentes).
// EdgeRuntime existe en Supabase; en local se espera sin más.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
export function enSegundoPlano(trabajo: Promise<unknown>) {
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(trabajo);
}
