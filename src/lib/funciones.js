// Llamada a una Edge Function de Supabase desde el navegador.
//
// functions.invoke envuelve los fallos y pierde el cuerpo de la respuesta, que
// es donde va el motivo ("No tienes permiso", "WhatsApp no está configurado…").
// Sin rescatarlo, todos los errores se ven igual: "Failed to send a request".
// La agenda ya lo hacía así (googleCalendar.js); esto es lo mismo para todas.

import { supabase } from "../supabase.js";

export async function invocar(nombre, cuerpo = {}) {
  const { data, error } = await supabase.functions.invoke(nombre, { body: cuerpo });
  if (error) {
    const detalle = await error.context?.json?.().catch(() => null);
    throw new Error(detalle?.error || `No se pudo completar (${nombre})`);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
