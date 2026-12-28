/**
 * [INPUT]: depende de pdfComoBlob de ./adjuntos.js; recibe el cliente de Supabase (no lo importa, para no crear un ciclo con supabase.js)
 * [OUTPUT]: exporta BUCKET y almacenDeArchivos(cliente) con guardar, bajar y borrandoCon
 * [POS]: unico sitio que habla con el almacenamiento de los PDF. Solo lo usa `db`; las pantallas no saben donde vive un archivo.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import { pdfComoBlob } from "./adjuntos.js";

export const BUCKET = "documentos";

async function huella(blob) {
  const resumen = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(resumen)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function almacenDeArchivos(cliente) {
  const cubo = () => cliente.storage.from(BUCKET);

  // Paginado: una lista cortada a las 1000 filas haria pasar por borrado un
  // documento que sigue ahi, y se perderia su archivo.
  const rutas = async () => {
    const todas = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await cliente.from("documents")
        .select("ruta:fields->>pdfPath").not("fields->>pdfPath", "is", null)
        .order("id").range(de, de + 999);
      if (error) throw error;
      todas.push(...data.map((d) => d.ruta));
      if (data.length < 1000) return todas;
    }
  };

  return {
    // Devuelve los `fields` que van a la base: con la ruta, sin el archivo. Se
    // sube antes de escribir la fila, para que ninguna apunte a la nada.
    async guardar({ id, fields = {} }) {
      const enBase64 = [fields.pdfData, fields.pdfDatos].find((v) => v?.startsWith?.("data:"));
      if (!enBase64) return fields;
      const blob = pdfComoBlob(enBase64);
      const ruta = `${id}/${await huella(blob)}.pdf`;
      const { error } = await cubo().upload(ruta, blob, { contentType: blob.type });
      // La ruta sale del contenido: si ya existe, es este mismo archivo.
      if (error && String(error.statusCode) !== "409" && !/exists|duplicate/i.test(error.message)) throw error;
      const resto = { ...fields, pdfPath: ruta };
      delete resto.pdfData;
      delete resto.pdfDatos;
      return resto;
    },

    async bajar(ruta) {
      const { data, error } = await cubo().download(ruta);
      if (error) throw error;
      return data;
    },

    // Borrar un paciente o un colegio arrastra sus documentos en la base, pero
    // no sus archivos. Se quitan los que dejaron de tener fila.
    async borrandoCon(borrar) {
      const antes = await rutas();
      await borrar();
      const quedan = new Set(await rutas());
      const sueltos = antes.filter((r) => !quedan.has(r));
      if (!sueltos.length) return;
      const { error } = await cubo().remove(sueltos);
      if (error) console.error("Archivos sin borrar:", sueltos, error);
    },
  };
}
