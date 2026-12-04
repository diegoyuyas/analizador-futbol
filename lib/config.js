// Competiciones gratuitas de football-data.org usadas para buscar equipos (10 = tope por minuto del plan gratis)
export const FD_COMPETICIONES = ["PL", "PD", "SA", "BL1", "FL1", "DED", "PPL", "ELC", "BSA", "CL"];

// Tiempos de caché en segundos
export const TTL = {
  equiposFD: 60 * 60 * 24 * 7, // listas de equipos: 7 días
  busquedaAF: 60 * 60 * 24, // búsquedas en API-Football: 1 día
  historial: 60 * 60 * 6, // últimos partidos: 6 horas
};

export const MIN_BUSQUEDA = 3;
export const PARTIDOS = 10;

export const FD_BASE = process.env.FD_BASE || "https://api.football-data.org/v4";
export const AF_BASE = process.env.AF_BASE || "https://v3.football.api-sports.io";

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
