import { ESPN_BASE, ESPN_LIGAS, TTL, PARTIDOS, ApiError, normalizar } from "./config.js";
import { conCache } from "./cache.js";

// API pública de ESPN (no oficial, sin clave). Puede cambiar sin aviso: por eso todo se lee de forma defensiva.
async function espnFetch(path) {
  let res;
  try {
    res = await fetch(ESPN_BASE + path, { cache: "no-store", signal: AbortSignal.timeout(9000) });
  } catch {
    throw new ApiError("ESPN no respondió a tiempo. Intenta de nuevo.", { status: 502, fuente: "espn" });
  }
  if (!res.ok) {
    throw new ApiError(
      res.status === 429
        ? "ESPN: demasiadas consultas seguidas. Espera un minuto e intenta de nuevo."
        : `ESPN respondió ${res.status}`,
      { status: res.status === 429 ? 429 : 502, fuente: "espn" }
    );
  }
  return res.json();
}

const espnEquipos = conCache("espn-equipos", TTL.equiposESPN, (path) => espnFetch(path));
const espnPartidos = conCache("espn-partidos", TTL.historial, (path) => espnFetch(path));

function equiposDeLiga(d) {
  const lista = d?.sports?.[0]?.leagues?.[0]?.teams || [];
  return lista.map((x) => x.team).filter((t) => t?.id);
}

async function todosLosEquipos() {
  const resultados = await Promise.allSettled(
    ESPN_LIGAS.map((l) => espnEquipos(`/apis/site/v2/sports/soccer/${l}/teams`))
  );
  const mapa = new Map();
  let fallidas = 0;
  resultados.forEach((r, i) => {
    if (r.status !== "fulfilled") { fallidas++; return; }
    const pais = ESPN_LIGAS_PAIS[ESPN_LIGAS[i]] || "";
    equiposDeLiga(r.value).forEach((t) => {
      if (mapa.has(t.id)) return; // la liga nacional va primero; las copas al final
      mapa.set(t.id, {
        id: Number(t.id),
        nombre: t.shortDisplayName || t.displayName || t.name,
        nombreCompleto: t.displayName || t.name || "",
        escudo: t.logos?.[0]?.href || null,
        pais,
        fuente: "espn",
      });
    });
  });
  return { equipos: [...mapa.values()], fallidas, error: fallidas === resultados.length ? resultados[0].reason : null };
}

// País de cada liga (para mostrarlo bajo el nombre del equipo)
const ESPN_LIGAS_PAIS = {
  "per.1": "Perú", "arg.1": "Argentina", "bra.1": "Brasil", "col.1": "Colombia", "chi.1": "Chile",
  "uru.1": "Uruguay", "ecu.1": "Ecuador", "par.1": "Paraguay", "bol.1": "Bolivia", "ven.1": "Venezuela",
  "mex.1": "México", "usa.1": "Estados Unidos", "tur.1": "Turquía", "sco.1": "Escocia", "bel.1": "Bélgica",
  "sau.1": "Arabia Saudita", "eng.1": "Inglaterra", "esp.1": "España", "ita.1": "Italia", "ger.1": "Alemania",
  "fra.1": "Francia", "ned.1": "Países Bajos", "por.1": "Portugal",
};

export async function listarEquiposESPN() {
  const { equipos, fallidas, error } = await todosLosEquipos();
  if (error) throw error;
  return { equipos, incompleto: fallidas > 0 };
}

export async function buscarEquiposESPN(q) {
  const { equipos, fallidas, error } = await todosLosEquipos();
  if (error) throw error;
  const qn = normalizar(q);
  const encontrados = equipos.filter(
    (e) => normalizar(e.nombre).includes(qn) || normalizar(e.nombreCompleto).includes(qn)
  );
  return { equipos: encontrados, incompleto: fallidas > 0 };
}

// El marcador puede venir como texto ("2") o como objeto ({ value: 2, displayValue: "2" })
function goles(c) {
  const s = c?.score;
  const v = s && typeof s === "object" ? (s.value ?? s.displayValue) : s;
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizarPartido(e, nombreLiga) {
  const comp = e?.competitions?.[0];
  if (!comp) return null;
  const terminado = comp.status?.type?.completed ?? e.status?.type?.completed;
  if (terminado !== true) return null;
  const cs = comp.competitors || [];
  const local = cs.find((c) => c.homeAway === "home");
  const visita = cs.find((c) => c.homeAway === "away");
  if (!local || !visita) return null;
  const gl = goles(local);
  const gv = goles(visita);
  if (gl === null || gv === null) return null;
  const idLocal = Number(local.team?.id ?? local.id);
  const idVisita = Number(visita.team?.id ?? visita.id);
  if (!Number.isFinite(idLocal) || !Number.isFinite(idVisita)) return null;
  const nombre = (c) => c.team?.shortDisplayName || c.team?.displayName || c.team?.name || "";
  return {
    id: Number(e.id),
    fecha: e.date || comp.date,
    competicion: e.league?.name || e.season?.displayName || nombreLiga || "",
    local: { id: idLocal, nombre: nombre(local) },
    visita: { id: idVisita, nombre: nombre(visita) },
    golesLocal: gl,
    golesVisita: gv,
    primerTiempoLocal: null, // este endpoint no trae el marcador del primer tiempo
    primerTiempoVisita: null,
  };
}

function extraer(d) {
  return (d?.events || []).map((e) => normalizarPartido(e, "")).filter(Boolean);
}

export async function historialESPN(id) {
  const base = `/apis/site/v2/sports/soccer/all/teams/${id}/schedule`;
  const mapa = new Map();
  const sumar = (d) => extraer(d).forEach((p) => mapa.set(p.id, p));

  sumar(await espnPartidos(base)); // temporada actual (todas las competiciones)
  // Si recién empieza la temporada, se completa con la anterior
  if (mapa.size < PARTIDOS) {
    try {
      sumar(await espnPartidos(`${base}?season=${new Date().getFullYear() - 1}`));
    } catch (e) {
      if (mapa.size === 0) throw e;
    }
  }
  return [...mapa.values()]
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    .slice(0, PARTIDOS);
}

export async function estadoESPN() {
  try {
    const d = await espnFetch(`/apis/site/v2/sports/soccer/${ESPN_LIGAS[0]}/teams`);
    return { ok: true, equiposLiga1Peru: equiposDeLiga(d).length };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
