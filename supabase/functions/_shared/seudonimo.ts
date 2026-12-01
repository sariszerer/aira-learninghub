// Quita nombres de un texto clínico antes de mandarlo a la IA. Puro: lo prueba
// vitest.
//
// Las observaciones de sesión se escriben con el nombre del niño ("Haim llegó
// cansado…") y a veces con el de la madre o el padre. A la IA le basta con "el
// niño" para razonar; el nombre de un menor no tiene por qué salir del centro.
// Se reemplaza cada nombre y apellido por separado, sin importar tildes ni
// mayúsculas, y solo como palabra entera ("Ana" no toca "Mariana").

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

export function seudonimizar(texto: string | null | undefined, nombres: (string | null | undefined)[], reemplazo = "el niño") {
  if (!texto) return "";
  const palabras = [...new Set(nombres
    .flatMap((n) => String(n ?? "").split(/\s+/))
    .map((p) => p.trim())
    .filter((p) => p.length >= 3))]
    .sort((a, b) => b.length - a.length);
  if (!palabras.length) return texto;

  // Se compara sobre una copia sin tildes y se corta el original por las
  // mismas posiciones (NFD + quitar marcas no cambia la longitud de las letras
  // base en los nombres latinos; si cambiara, se cae al texto sin tildes).
  const base = sinTildes(texto);
  const exacto = base.length === texto.length;
  const fuente = exacto ? texto : base;
  const patron = new RegExp(
    `(?<![\\p{L}\\p{N}])(${palabras.map((p) => sinTildes(p).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}])`,
    "giu",
  );
  let salida = "";
  let ultimo = 0;
  for (const m of base.matchAll(patron)) {
    salida += fuente.slice(ultimo, m.index) + reemplazo;
    ultimo = m.index! + m[0].length;
  }
  return salida + fuente.slice(ultimo);
}
