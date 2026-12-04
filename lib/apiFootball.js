import { AF_BASE, TTL, PARTIDOS, ApiError, normalizar } from "./config.js";
import { conCache } from "./cache.js";

async function afFetch(path) {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new ApiError("Falta la variable API_FOOTBALL_KEY en Vercel.", { status: 500, fuente: "af" });
  const res = await fetch(AF_BASE + path, { headers: { "x-apisports-key": key } });
  let json = null;
  try { json = await res.json(); } catch {}
  // API-Football devuelve 200 aunque haya errores: viajan dentro de "errors"
  const errs = json?.errors;
  const lista = Array.isArray(errs) ? errs : errs ? Object.values(errs) : [];
  if (!res.ok || lista.length > 0) {
    const detalle = lista.join(" ") || `código ${res.status}`;
    const limite = /request limit|rate limit/i.test(detalle);
    throw new ApiError(`API-Football: ${detalle}`, { status: limite ? 429 : 502, fuente: "af" });
  }
  return { respuesta: json?.response || [], restante: res.headers.get("x-ratelimit-requests-remaining") };
}

const afBusqueda = conCache("af-busqueda", TTL.busquedaAF, async (path) => (await afFetch(path)).respuesta);
const afPartidos = conCache("af-partidos", TTL.historial, async (path) => (await afFetch(path)).respuesta);

export async function buscarEquiposAF(q) {
  // La API solo acepta letras, números y espacios
  const limpio = normalizar(q);
  const lista = await afBusqueda(`/teams?search=${encodeURIComponent(limpio)}`);
  return lista.map((x) => ({
    id: x.team.id,
    nombre: x.team.name,
    nombreCompleto: x.team.name,
    escudo: x.team.logo || null,
    pais: x.team.country || "",
    fuente: "af",
  }));
}

const TERMINADOS = new Set(["FT", "AET", "PEN"]);

function normalizarPartido(f) {
  if (!TERMINADOS.has(f.fixture?.status?.short)) return null;
  const ft = f.score?.fulltime;
  const gl = ft?.home ?? f.goals?.home;
  const gv = ft?.away ?? f.goals?.away;
  if (gl == null || gv == null) return null;
  return {
    id: f.fixture.id,
    fecha: f.fixture.date,
    competicion: f.league?.name || "",
    local: { id: f.teams.home.id, nombre: f.teams.home.name },
    visita: { id: f.teams.away.id, nombre: f.teams.away.name },
    golesLocal: gl,
    golesVisita: gv,
    primerTiempoLocal: f.score?.halftime?.home ?? null,
    primerTiempoVisita: f.score?.halftime?.away ?? null,
  };
}

export async function historialAF(id) {
  // Intento 1: una sola petición con los últimos 10
  try {
    const r = await afPartidos(`/fixtures?team=${id}&last=${PARTIDOS}`);
    const p = r.map(normalizarPartido).filter(Boolean);
    if (p.length > 0) return ordenar(p);
  } catch (e) {
    if (e.status === 429 || e.status === 500) throw e;
    // El plan gratis puede bloquear "last": se prueba por temporada
  }
  // Intento 2: por temporada (actual y, si hace falta, la anterior)
  const anio = new Date().getFullYear();
  let partidos = [];
  let primerError = null;
  for (const temporada of [anio, anio - 1]) {
    try {
      const r = await afPartidos(`/fixtures?team=${id}&season=${temporada}`);
      partidos = partidos.concat(r.map(normalizarPartido).filter(Boolean));
      if (partidos.length >= PARTIDOS) break;
    } catch (e) {
      primerError = primerError || e;
    }
  }
  if (partidos.length === 0 && primerError) {
    if (/plan|access/i.test(primerError.message)) {
      throw new ApiError(
        "Tu plan gratuito de API-Football no da acceso a la temporada actual, así que no hay partidos recientes de este equipo. Hace falta el plan de pago u otra fuente de datos.",
        { status: 403, fuente: "af" }
      );
    }
    throw primerError;
  }
  return ordenar(partidos);
}

function ordenar(p) {
  return p.sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, PARTIDOS);
}

// Diagnóstico sin caché: /status no gasta requests; "profundo" prueba la temporada actual de la Liga 1 de Perú
export async function estadoAF(profundo = false) {
  try {
    const key = process.env.API_FOOTBALL_KEY;
    if (!key) return { ok: false, error: "Falta API_FOOTBALL_KEY" };
    const { respuesta } = await afFetch("/status");
    const info = Array.isArray(respuesta) ? respuesta[0] : respuesta;
    const out = {
      ok: true,
      plan: info?.subscription?.plan,
      usadasHoy: info?.requests?.current,
      limiteDiario: info?.requests?.limit_day,
    };
    if (profundo) {
      const anio = new Date().getFullYear();
      try {
        await afFetch(`/standings?league=281&season=${anio}`);
        out.liga1PeruTemporadaActual = "acceso permitido";
      } catch (e) {
        out.liga1PeruTemporadaActual = e.message;
      }
    }
    return out;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
