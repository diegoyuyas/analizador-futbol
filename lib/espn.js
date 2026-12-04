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
      { status: res.status === 429 ? 429 : res.status === 404 ? 404 : 502, fuente: "espn" }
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
        liga: ESPN_LIGAS[i], // código de ESPN de la primera liga donde aparece (la nacional va antes que las copas)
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

// Diagnóstico: muestra qué datos de jugadores entrega ESPN para un equipo (plantilla, lesiones y ficha de un partido)
export async function sondearJugadores(equipo, liga, incluirCrudo = false) {
  const base = `/apis/site/v2/sports/soccer/${liga}`;
  const salida = { liga, equipo: Number(equipo) };

  try {
    const d = await espnFetch(`${base}/teams/${equipo}/roster`);
    let lista = d?.athletes || [];
    if (lista[0]?.items) lista = lista.flatMap((g) => g.items || []); // algunas ligas agrupan por posición
    const lesionados = lista.filter((j) => j.injuries?.length);
    salida.plantilla = {
      ok: lista.length > 0,
      total: lista.length,
      conLesion: lesionados.length,
      estados: [...new Set(lista.map((j) => j.status?.name || j.status?.type || j.status?.abbreviation).filter(Boolean))],
      camposJugador: Object.keys(lista[0] || {}),
      lesionados: lesionados.slice(0, 10).map((j) => ({ nombre: j.displayName || j.fullName, lesiones: j.injuries })),
      ejemplo: incluirCrudo ? lista[0] : undefined,
    };
  } catch (e) {
    salida.plantilla = { ok: false, error: e.message };
  }

  try {
    const sch = await espnFetch(`/apis/site/v2/sports/soccer/all/teams/${equipo}/schedule`);
    const terminados = (sch?.events || [])
      .filter((e) => e?.competitions?.[0]?.status?.type?.completed === true)
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 3);
    if (terminados.length === 0) throw new Error("No hay partidos terminados para probar.");
    let ultimoError = null;
    for (const ev of terminados) {
      try {
        const s = await espnFetch(`${base}/summary?event=${ev.id}`);
        const rosters = s?.rosters || [];
        const jug = rosters.flatMap((r) => r.roster || []);
        salida.partido = {
          ok: jug.length > 0,
          evento: ev.id,
          fecha: ev.date,
          clavesSummary: Object.keys(s || {}),
          equiposConAlineacion: rosters.length,
          jugadores: jug.length,
          titulares: jug.filter((j) => j.starter).length,
          estadisticas: [...new Set(jug.flatMap((j) => (j.stats || []).map((x) => x.name)))],
          eventosClave: (s?.keyEvents || []).length,
          boxscoreJugadores: Boolean(s?.boxscore?.players),
          ejemplo: incluirCrudo ? jug[0] : undefined,
        };
        ultimoError = null;
        break;
      } catch (e) {
        ultimoError = e; // el partido puede ser de otra liga distinta a la indicada: se prueba el siguiente
      }
    }
    if (ultimoError) throw ultimoError;
  } catch (e) {
    salida.partido = { ok: false, error: e.message };
  }
  return salida;
}

// ---- Jugadores ----
// Se guarda solo lo necesario de cada ficha (la respuesta completa de ESPN es enorme y no cabe en caché)
function compactarResumen(d) {
  return (d?.rosters || [])
    .map((r) => ({
      id: String(r.team?.id ?? ""),
      jugadores: (r.roster || [])
        .map((j) => {
          const st = {};
          (j.stats || []).forEach((x) => {
            const v = Number(x.value ?? x.displayValue);
            if (Number.isFinite(v)) st[x.name] = v;
          });
          return {
            id: String(j.athlete?.id ?? ""),
            nombre: j.athlete?.displayName || j.athlete?.fullName || "",
            pos: j.position?.abbreviation || j.athlete?.position?.abbreviation || "",
            titular: Boolean(j.starter),
            st,
          };
        })
        .filter((j) => j.id),
    }))
    .filter((e) => e.id && e.jugadores.length > 0);
}

// Ficha de un partido terminado. null = ESPN no la tiene en esa liga (se guarda); si falla por otro motivo, lanza error (no se guarda)
export const resumenPartidoESPN = conCache("espn-resumen", TTL.resumenPartido, async (liga, evento) => {
  let d;
  try {
    d = await espnFetch(`/apis/site/v2/sports/soccer/${liga}/summary?event=${evento}`);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
  const equipos = compactarResumen(d);
  if (equipos.length === 0) throw new ApiError("ESPN aún no publica las alineaciones de ese partido.", { status: 404, fuente: "espn" });
  return { equipos };
});

// Plantilla actual: quién sigue en el equipo y quién figura lesionado
export const plantillaESPN = conCache("espn-plantilla", TTL.historial, async (liga, equipo) => {
  const d = await espnFetch(`/apis/site/v2/sports/soccer/${liga}/teams/${equipo}/roster`);
  let lista = d?.athletes || [];
  if (lista[0]?.items) lista = lista.flatMap((g) => g.items || []);
  return lista.map((j) => {
    const i = j.injuries?.[0];
    const txt = i ? i.type?.description || i.details?.type || i.status : null;
    return {
      id: String(j.id),
      nombre: j.displayName || j.fullName || "",
      lesion: i ? (typeof txt === "string" && txt ? txt : "lesionado") : null,
      estado: typeof j.status?.name === "string" ? j.status.name : "",
    };
  });
});

// Últimos enfrentamientos directos entre dos equipos (busca en la temporada actual y las 2 anteriores)
export async function enfrentamientosESPN(idA, idB, cantidad = 2) {
  const a = Number(idA), b = Number(idB);
  const anio = new Date().getFullYear();
  const base = `/apis/site/v2/sports/soccer/all/teams/${a}/schedule`;
  const rutas = [base, `${base}?season=${anio - 1}`, `${base}?season=${anio - 2}`];
  const mapa = new Map();
  let ultimoError = null;
  for (const ruta of rutas) {
    try {
      extraer(await espnPartidos(ruta)).forEach((p) => {
        const ids = [p.local.id, p.visita.id];
        if (ids.includes(a) && ids.includes(b)) mapa.set(p.id, p);
      });
    } catch (e) {
      ultimoError = e;
    }
    if (mapa.size >= cantidad) break;
  }
  if (mapa.size === 0 && ultimoError) throw ultimoError;
  return [...mapa.values()].sort((x, y) => new Date(y.fecha) - new Date(x.fecha)).slice(0, cantidad);
}
