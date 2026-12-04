// Competiciones gratuitas de football-data.org usadas para buscar equipos (10 = tope por minuto del plan gratis)
export const FD_COMPETICIONES = ["PL", "PD", "SA", "BL1", "FL1", "DED", "PPL", "ELC", "BSA", "CL"];

// Tiempos de caché en segundos
export const TTL = {
  equiposFD: 60 * 60 * 24 * 7, // listas de equipos: 7 días
  busquedaAF: 60 * 60 * 24, // búsquedas en API-Football: 1 día
  equiposESPN: 60 * 60 * 24 * 7, // listas de equipos (ESPN): 7 días
  historial: 60 * 60 * 6, // últimos partidos: 6 horas
  resumenPartido: 60 * 60 * 24 * 30, // ficha de un partido terminado (no cambia): 30 días
};

export const MIN_BUSQUEDA = 3;
export const PARTIDOS = 10;

export const FD_BASE = process.env.FD_BASE || "https://api.football-data.org/v4";
export const AF_BASE = process.env.AF_BASE || "https://v3.football.api-sports.io";

export const ESPN_BASE = process.env.ESPN_BASE || "https://site.api.espn.com";
// Ligas de ESPN usadas para buscar equipos (la primera es la Liga 1 de Perú). Agrega o quita códigos aquí.
export const ESPN_LIGAS = [
  "per.1", "arg.1", "bra.1", "col.1", "chi.1", "uru.1", "ecu.1", "par.1", "bol.1", "ven.1",
  "eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "ned.1", "por.1", "tur.1", "sco.1", "bel.1",
  "mex.1", "usa.1", "sau.1",
  "uefa.champions", "uefa.europa", "conmebol.libertadores", "conmebol.sudamericana",
];

export class ApiError extends Error {
  constructor(mensaje, { status = 502, fuente = "" } = {}) {
    super(mensaje);
    this.status = status;
    this.fuente = fuente;
  }
}

export function normalizar(txt = "") {
  return String(txt)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Clubes que juegan de local en altura (metros sobre el nivel del mar, aproximado). Edita la lista si hace falta.
export const ALTURA_EQUIPOS = [
  ["huancayo", 3260], ["cusco", 3400], ["cienciano", 3400], ["garcilaso", 3400], ["binacional", 3825],
  ["ayacucho", 2760], ["utc", 2750], ["adt", 3050], ["bolivar", 3640], ["the strongest", 3640],
  ["always ready", 4000], ["liga de quito", 2850], ["independiente del valle", 2500], ["aucas", 2850], ["millonarios", 2600],
];

export function alturaDe(nombre = "") {
  const n = normalizar(nombre);
  const x = ALTURA_EQUIPOS.find(([clave]) => n.includes(clave));
  return x ? x[1] : 0;
}
