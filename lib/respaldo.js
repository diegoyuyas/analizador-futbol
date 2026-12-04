import { PARTIDOS, ApiError, normalizar } from "./config.js";
import { listarEquiposESPN, historialESPN } from "./espn.js";
import { buscarEquiposAF, historialAF } from "./apiFootball.js";
import { listarEquiposFD, historialFD } from "./footballData.js";

// Orden de prioridad para analizar cualquier partido
export const ORDEN_FUENTES = ["espn", "af", "fd"];
export const NOMBRE_FUENTE = { espn: "ESPN", af: "API-Football", fd: "football-data.org" };

// Busca al equipo por nombre entre los candidatos de otra fuente.
// Prefiere coincidencia exacta; si no, acepta solo si hay UN candidato claramente parecido.
export function elegir(candidatos, nombre) {
  const q = normalizar(nombre);
  if (q.length < 3) return null;
  const nombresDe = (c) => [c.nombre, c.nombreCompleto].map(normalizar).filter(Boolean);
  const exacto = candidatos.find((c) => nombresDe(c).includes(q));
  if (exacto) return exacto;
  const parecidos = candidatos.filter((c) =>
    nombresDe(c).some((n) => (n.length >= 4 && q.includes(n)) || (q.length >= 4 && n.includes(q)))
  );
  return parecidos.length === 1 ? parecidos[0] : null;
}

async function candidatosEn(fuente, nombre) {
  if (fuente === "espn") return (await listarEquiposESPN()).equipos;
  if (fuente === "fd") return (await listarEquiposFD()).equipos;
  // API-Football busca por texto (gasta requests): primero el nombre completo y luego su última palabra
  const q = normalizar(nombre);
  const ultima = q.split(" ").pop();
  const intentos = [q, ...(ultima.length >= 4 && ultima !== q ? [ultima] : [])];
  let todos = [];
  for (const t of intentos) {
    todos = todos.concat(await buscarEquiposAF(t));
    if (elegir(todos, nombre)) break;
  }
  return todos;
}

const HISTORIALES = { espn: historialESPN, af: historialAF, fd: historialFD };

// Devuelve los últimos partidos probando ESPN, luego API-Football y por último football-data.org.
// La fuente de donde salió el equipo usa su ID directo; en las demás se busca por nombre.
export async function historialConRespaldo({ fuente, id, nombre }) {
  const errores = [];
  for (const f of ORDEN_FUENTES) {
    try {
      let idF = f === fuente ? Number(id) : null;
      if (idF === null) {
        const c = elegir(await candidatosEn(f, nombre), nombre);
        if (!c) throw new ApiError(`No encontré a ${nombre || "el equipo"} en ${NOMBRE_FUENTE[f]}.`, { status: 404, fuente: f });
        idF = c.id;
      }
      const partidos = await HISTORIALES[f](idF);
      if (partidos.length > 0) return { partidos, fuente: f, id: idF };
      throw new ApiError(`${NOMBRE_FUENTE[f]} no devolvió partidos recientes.`, { status: 404, fuente: f });
    } catch (e) {
      errores.push({ fuente: f, error: e });
    }
  }
  const detalle = errores.map((x) => x.error.message).join(" ");
  throw new ApiError(`No se pudieron obtener los últimos ${PARTIDOS} partidos. ${detalle}`, {
    status: errores.every((x) => x.error.status === 404) ? 404 : 502,
  });
}
