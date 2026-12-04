import { FD_BASE, FD_COMPETICIONES, TTL, PARTIDOS, ApiError, normalizar } from "./config.js";
import { conCache } from "./cache.js";

async function fdFetch(path) {
  const key = process.env.FOOTBALL_DATA_KEY;
  if (!key) throw new ApiError("Falta la variable FOOTBALL_DATA_KEY en Vercel.", { status: 500, fuente: "fd" });
  const res = await fetch(FD_BASE + path, { headers: { "X-Auth-Token": key } });
  if (!res.ok) {
    let detalle = "";
    try { detalle = (await res.json()).message || ""; } catch {}
    const msg =
      res.status === 429
        ? "football-data.org: límite por minuto alcanzado. Espera un minuto e intenta de nuevo."
        : `football-data.org respondió ${res.status}${detalle ? ": " + detalle : ""}`;
    throw new ApiError(msg, { status: res.status === 429 ? 429 : 502, fuente: "fd" });
  }
  return res.json();
}

const fdEquipos = conCache("fd-equipos", TTL.equiposFD, (path) => fdFetch(path));
const fdPartidos = conCache("fd-partidos", TTL.historial, (path) => fdFetch(path));

// Lista de equipos de las ligas gratuitas (cada competición se guarda 7 días)
async function todosLosEquipos() {
  const resultados = await Promise.allSettled(
    FD_COMPETICIONES.map((c) => fdEquipos(`/competitions/${c}/teams`))
  );
  const mapa = new Map();
  let fallidas = 0;
  resultados.forEach((r) => {
    if (r.status !== "fulfilled") { fallidas++; return; }
    (r.value.teams || []).forEach((t) => {
      if (mapa.has(t.id)) return; // la liga nacional va primero; la Champions al final
      mapa.set(t.id, {
        id: t.id,
        nombre: t.shortName || t.name,
        nombreCompleto: t.name,
        escudo: t.crest || null,
        pais: t.area?.name || "",
        fuente: "fd",
      });
    });
  });
  return { equipos: [...mapa.values()], fallidas, error: fallidas === resultados.length ? resultados[0].reason : null };
}

export async function listarEquiposFD() {
  const { equipos, fallidas, error } = await todosLosEquipos();
  if (error) throw error;
  return { equipos, incompleto: fallidas > 0 };
}

export async function buscarEquiposFD(q) {
  const { equipos, fallidas, error } = await todosLosEquipos();
  if (error) throw error;
  const qn = normalizar(q);
  const encontrados = equipos.filter(
    (e) => normalizar(e.nombre).includes(qn) || normalizar(e.nombreCompleto).includes(qn)
  );
  return { equipos: encontrados, incompleto: fallidas > 0 };
}

function normalizarPartido(m) {
  const ft = m.score?.fullTime || {};
  if (ft.home == null || ft.away == null) return null;
  return {
    id: m.id,
    fecha: m.utcDate,
    competicion: m.competition?.name || "",
    local: { id: m.homeTeam.id, nombre: m.homeTeam.shortName || m.homeTeam.name },
    visita: { id: m.awayTeam.id, nombre: m.awayTeam.shortName || m.awayTeam.name },
    golesLocal: ft.home,
    golesVisita: ft.away,
    primerTiempoLocal: m.score?.halfTime?.home ?? null,
    primerTiempoVisita: m.score?.halfTime?.away ?? null,
    _temporada: m.season?.startDate ? Number(m.season.startDate.slice(0, 4)) : null,
  };
}

export async function historialFD(id) {
  const base = `/teams/${id}/matches?status=FINISHED`;
  let partidos = ((await fdPartidos(base)).matches || []).map(normalizarPartido).filter(Boolean);
  // Si la temporada recién empieza y hay menos de 10, se completa con la anterior
  if (partidos.length < PARTIDOS && partidos.length > 0 && partidos[0]._temporada) {
    const prev = Math.min(...partidos.map((p) => p._temporada)) - 1;
    try {
      const extra = ((await fdPartidos(`${base}&season=${prev}`)).matches || [])
        .map(normalizarPartido)
        .filter(Boolean);
      partidos = partidos.concat(extra);
    } catch {}
  }
  partidos.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  return partidos.slice(0, PARTIDOS).map(({ _temporada, ...resto }) => resto);
}

export async function estadoFD() {
  const key = process.env.FOOTBALL_DATA_KEY;
  if (!key) return { ok: false, error: "Falta FOOTBALL_DATA_KEY" };
  try {
    await fdFetch("/competitions/PL");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
