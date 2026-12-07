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

// ─── Claves por expediente, para el chat ────────────────────────────────────
// En el chat dirección escribe nombres de niños ("¿qué le falta a Ana?") y la
// IA tiene que poder nombrar a un niño distinto de otro sin conocer su nombre.
// Cada niño recibe una clave estable [N01], [N02]… (orden por id, así la misma
// clave sirve en toda la conversación). Lo que va a la IA lleva claves; lo que
// vuelve al navegador lleva nombres. El nombre solo lo ve quien ya podía verlo.
//
// Un nombre suelto ("Ana") solo se cambia si no hay otro niño con ese nombre o
// apellido: ante la duda se deja la clave sin asignar y la IA pregunta cuál.

export type NinoClave = { id: string; name: string; lastName?: string | null };

export function crearClaves(ninos: NinoClave[]) {
  const orden = [...ninos].sort((a, b) => a.id.localeCompare(b.id));
  const clave = new Map<string, string>(); // id -> [N01]
  const nombreDe = new Map<string, string>(); // [N01] -> "Ana Pérez"
  orden.forEach((n, i) => {
    const k = `[N${String(i + 1).padStart(2, "0")}]`;
    clave.set(n.id, k);
    nombreDe.set(k, `${n.name} ${n.lastName ?? ""}`.trim());
  });

  const norm = (s: string) => sinTildes(s).toLowerCase();
  // texto normalizado -> clave. Nombre completo siempre; nombre o apellido solos
  // solo si son únicos entre todos los niños.
  const buscar = new Map<string, string>();
  const contar = new Map<string, number>();
  const palabras = (n: NinoClave) => [n.name, n.lastName].flatMap((p) => String(p ?? "").split(/\s+/)).filter((p) => p.length >= 3);
  orden.forEach((n) => new Set(palabras(n).map(norm)).forEach((p) => contar.set(p, (contar.get(p) ?? 0) + 1)));
  orden.forEach((n) => {
    const k = clave.get(n.id)!;
    const completo = `${n.name} ${n.lastName ?? ""}`.trim();
    if (completo.length >= 3) buscar.set(norm(completo), k);
    palabras(n).forEach((p) => { if (contar.get(norm(p)) === 1) buscar.set(norm(p), k); });
  });

  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const alternativas = [...buscar.keys()].sort((a, b) => b.length - a.length).map(esc);
  const patron = alternativas.length
    ? new RegExp(`(?<![\\p{L}\\p{N}])(${alternativas.join("|")})(?![\\p{L}\\p{N}])`, "giu")
    : null;

  const idPorClave = new Map([...clave].map(([id, k]) => [k, id]));

  return {
    clave: (id: string) => clave.get(id) ?? null,
    // La clave que dijo la IA ([N07] o N07) -> id del niño, para consultarlo.
    idDe: (k: string) => idPorClave.get(`[${String(k).replace(/[\[\]]/g, "")}]`) ?? null,
    // Nombres -> claves. Lo que escribe la persona antes de ir a la IA.
    aClaves(texto: string) {
      if (!patron || !texto) return texto;
      const base = sinTildes(texto);
      const fuente = base.length === texto.length ? texto : base;
      let salida = "", ultimo = 0;
      for (const m of base.matchAll(patron)) {
        const k = buscar.get(norm(m[0].replace(/\s+/g, " ")));
        salida += fuente.slice(ultimo, m.index) + (k ?? m[0]);
        ultimo = m.index! + m[0].length;
      }
      return salida + fuente.slice(ultimo);
    },
    // Claves -> nombres. Lo que contesta la IA antes de llegar a la pantalla.
    aNombres(texto: string) {
      return texto.replace(/\[?N(\d{2,3})\]?/g, (m, n) => nombreDe.get(`[N${n}]`) ?? m);
    },
  };
}
