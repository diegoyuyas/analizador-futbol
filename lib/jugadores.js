import { ESPN_LIGAS } from "./config.js";
import { listarEquiposESPN, historialESPN, resumenPartidoESPN, plantillaESPN } from "./espn.js";
import { elegir } from "./respaldo.js";

const COPAS = ESPN_LIGAS.filter((l) => l.startsWith("uefa.") || l.startsWith("conmebol."));
const TOPE_PERDIDA_ATAQUE = 0.15; // máximo que bajan los goles esperados de un equipo por bajas
const PESO_PORTERO = 0.05; // si falta el portero titular, el rival anota un poco más

async function enParalelo(items, n, fn) {
  const res = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        res[k] = await fn(items[k], k);
      }
    })
  );
  return res;
}

export async function resolverEquipoESPN(fuente, id, nombre) {
  const { equipos } = await listarEquiposESPN();
  if (fuente === "espn") return equipos.find((e) => String(e.id) === String(id)) || { id: Number(id), nombre, liga: null };
  return elegir(equipos, nombre);
}

// Estadísticas de cada jugador en los últimos partidos de un equipo (ID de ESPN) y señales de baja
export async function analizarEquipoESPN(eq, limiteMs = Date.now() + 20000) {
  const idStr = String(eq.id);
  const partidos = await historialESPN(eq.id);
  const ligas = [...new Set([eq.liga, ...COPAS].filter(Boolean))].slice(0, 5);

  const [fichas, plantilla] = await Promise.all([
    enParalelo(partidos, 5, async (p) => {
      for (const liga of ligas) {
        if (Date.now() > limiteMs) return null;
        try {
          const r = await resumenPartidoESPN(liga, String(p.id));
          const e = r?.equipos?.find((x) => x.id === idStr);
          if (e) return e;
        } catch {
          // prueba la siguiente competición
        }
      }
      return null;
    }),
    eq.liga ? plantillaESPN(eq.liga, eq.id).catch(() => null) : Promise.resolve(null),
  ]);

  const jug = new Map();
  const detalle = [];
  let usados = 0, golesEquipo = 0, puntosTotal = 0, acumulados = 0;

  partidos.forEach((p, i) => {
    const ficha = fichas[i];
    if (!ficha) { detalle.push(null); return; }
    // Si ESPN entregara totales de temporada en vez de datos del partido, ese partido se descarta
    if (ficha.jugadores.some((j) => (j.st.appearances || 0) > 1)) { acumulados++; detalle.push(null); return; }
    const esLocal = p.local.id === eq.id;
    const gf = esLocal ? p.golesLocal : p.golesVisita;
    const gc = esLocal ? p.golesVisita : p.golesLocal;
    const pts = gf > gc ? 3 : gf === gc ? 1 : 0;
    usados++; golesEquipo += gf; puntosTotal += pts;
    const jugaron = new Set();
    ficha.jugadores.forEach((j) => {
      const s = j.st;
      const jugo = j.titular || (s.appearances || 0) > 0 || (s.subIns || 0) > 0;
      if (!jugo) return;
      const r = jug.get(j.id) || { id: j.id, nombre: j.nombre, pos: j.pos, pj: 0, tit: 0, g: 0, a: 0, tp: 0, par: 0, pts: 0 };
      r.pj++; r.pts += pts;
      if (j.titular) r.tit++;
      r.g += s.totalGoals || 0;
      r.a += s.goalAssists || 0;
      r.tp += s.shotsOnTarget || 0;
      r.par += s.saves || 0;
      if (!r.pos && j.pos) r.pos = j.pos;
      jug.set(j.id, r);
      jugaron.add(j.id);
    });
    detalle.push({ jugaron, rojas: ficha.jugadores.filter((j) => (j.st.redCards || 0) > 0).map((j) => j.id) });
  });

  if (usados === 0) {
    return { ok: false, motivo: acumulados ? "ESPN entrega totales de temporada, no datos por partido." : "ESPN no tiene alineaciones ni estadísticas de jugadores para estos partidos." };
  }

  const enPlantilla = plantilla ? new Map(plantilla.map((j) => [j.id, j])) : null;
  const ranking = [...jug.values()]
    .filter((j) => j.pj >= 3 && (!enPlantilla || enPlantilla.has(j.id)))
    .map((j) => ({ ...j, indice: 3 * j.g + 2 * j.a + 0.5 * j.tp + 0.4 * j.par + 0.3 * j.tit, portero: j.par > 0 && j.g === 0 }))
    .sort((x, y) => y.indice - x.indice);

  const redondo = (n) => Math.round(n * 10) / 10;
  const conSin = (j) => {
    const sin = usados - j.pj;
    return { con: redondo(j.pts / j.pj), nCon: j.pj, sin: sin >= 3 ? redondo((puntosTotal - j.pts) / sin) : null, nSin: sin };
  };

  // Estado de cada jugador importante: lesión de ESPN, expulsión en el último partido, o ausencias recientes
  const ultimo = partidos.length > 0 && detalle[0] ? detalle[0] : null;
  const anterior = detalle[1] || null;
  const estadoDe = (j) => {
    const info = enPlantilla?.get(j.id);
    if (info?.lesion) return { tipo: "lesionado", detalle: `Lesionado según ESPN (${info.lesion})`, peso: 1 };
    if (info && /out|injur|suspend/i.test(info.estado)) return { tipo: "lesionado", detalle: `ESPN lo marca como "${info.estado}"`, peso: 1 };
    if (ultimo?.rojas.includes(j.id)) return { tipo: "suspension", detalle: "Fue expulsado en el último partido (posible suspensión)", peso: 1 };
    if (ultimo && !ultimo.jugaron.has(j.id)) {
      if (anterior && !anterior.jugaron.has(j.id)) return { tipo: "probable", detalle: "No jugó los 2 últimos partidos (probable baja)", peso: 1 };
      return { tipo: "duda", detalle: "No jugó el último partido (puede ser baja o rotación)", peso: 0.5 };
    }
    return null;
  };

  const compartir = (j) => (golesEquipo > 0 ? (j.g + j.a) / golesEquipo : 0);
  const candidatos = ranking.slice(0, 6);
  const bajas = candidatos
    .map((j) => ({ j, e: estadoDe(j) }))
    .filter((x) => x.e)
    .map(({ j, e }) => ({ nombre: j.nombre, pos: j.pos, portero: j.portero, ...e, aporte: Math.round(compartir(j) * 100) }));

  const perdidaAtaque = Math.min(
    TOPE_PERDIDA_ATAQUE,
    0.4 * bajas.reduce((t, b) => t + b.peso * (b.aporte / 100), 0)
  );
  const perdidaDefensa = bajas.some((b) => b.portero) ? PESO_PORTERO * Math.max(...bajas.filter((b) => b.portero).map((b) => b.peso)) : 0;

  return {
    ok: true,
    partidosAnalizados: usados,
    partidosTotal: partidos.length,
    clave: ranking.slice(0, 4).map((j) => {
      const e = estadoDe(j);
      return { nombre: j.nombre, pos: j.pos, portero: j.portero, pj: j.pj, tit: j.tit, g: j.g, a: j.a, par: j.par, conSin: conSin(j), estado: e ? { tipo: e.tipo, detalle: e.detalle } : null };
    }),
    bajas,
    perdidaAtaque: Math.round(perdidaAtaque * 100) / 100,
    perdidaDefensa,
  };
}

// Compara las bajas de los dos equipos y dice a quién favorecen
export function ventajaPorBajas(local, visita) {
  const debil = (e) => (e?.ok ? e.perdidaAtaque + e.perdidaDefensa : 0);
  const dl = debil(local), dv = debil(visita);
  const dif = dl - dv;
  const hay = (e) => e?.ok && e.bajas.length > 0;
  if (!hay(local) && !hay(visita)) return { hacia: "ninguna", nivel: "ninguno" };
  if (Math.abs(dif) < 0.03) return { hacia: "ninguna", nivel: "ninguno" };
  return { hacia: dif > 0 ? "visita" : "local", nivel: Math.abs(dif) < 0.08 ? "leve" : "moderada" };
}

