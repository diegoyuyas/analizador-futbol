import { ESPN_LIGAS } from "./config.js";
import { listarEquiposESPN, historialESPN, resumenPartidoESPN, plantillaESPN } from "./espn.js";
import { elegir } from "./respaldo.js";

const COPAS = ESPN_LIGAS.filter((l) => l.startsWith("uefa.") || l.startsWith("conmebol."));
const TOPE_PERDIDA = 0.2; // máximo que pierde un equipo por bajas
const TOPE_REGRESO = 0.1; // máximo que gana un equipo por jugadores que regresan
const FACTOR_BAJA = 0.6; // pérdida = 60% del peso de los jugadores que faltan
const FACTOR_REGRESO = 0.3;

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
// Cambios manuales del usuario: "ID:b,ID:j" (b = no juega, j = juega) -> { ID: "b" | "j" }
export function parseManual(txt) {
  const out = {};
  if (typeof txt !== "string" || !/^(\d{1,12}:[bj])(,\d{1,12}:[bj]){0,29}$/.test(txt)) return out;
  txt.split(",").forEach((x) => {
    const [id, v] = x.split(":");
    out[id] = v;
  });
  return out;
}

export async function analizarEquipoESPN(eq, limiteMs = Date.now() + 20000, manual = {}) {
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

  // Estado de cada jugador importante: lesión de ESPN, expulsión en el último partido, ausencias recientes o regreso
  const ultimo = partidos.length > 0 && detalle[0] ? detalle[0] : null;
  const anterior = detalle[1] || null;
  const previos = detalle.slice(1, 5).filter(Boolean);
  const estadoAuto = (j) => {
    const info = enPlantilla?.get(j.id);
    if (info?.lesion) return { tipo: "lesionado", detalle: `Lesionado según ESPN (${info.lesion})`, peso: 1 };
    if (info && /out|injur|suspend/i.test(info.estado)) return { tipo: "lesionado", detalle: `ESPN lo marca como "${info.estado}"`, peso: 1 };
    if (ultimo?.rojas.includes(j.id)) return { tipo: "suspension", detalle: "Fue expulsado en el último partido (posible suspensión)", peso: 1 };
    if (ultimo && !ultimo.jugaron.has(j.id)) {
      if (anterior && !anterior.jugaron.has(j.id)) return { tipo: "probable", detalle: "No jugó los 2 últimos partidos (probable baja)", peso: 1 };
      return { tipo: "duda", detalle: "No jugó el último partido (puede ser baja o rotación)", peso: 0.5 };
    }
    if (ultimo && previos.length >= 3) {
      const faltas = previos.filter((d) => !d.jugaron.has(j.id)).length;
      if (faltas >= 2) return { tipo: "regreso", detalle: `Volvió en el último partido tras perderse ${faltas} de los ${previos.length} anteriores`, peso: 0 };
    }
    return null;
  };

  // Lo que el usuario marcó a mano manda sobre lo automático
  const estadoDe = (j) => {
    const auto = estadoAuto(j);
    const m = manual[j.id];
    if (m === "b") return { tipo: "manual_baja", detalle: "Lo marcaste como baja", peso: 1 };
    if (m === "j") return auto?.tipo === "regreso" ? auto : { tipo: "manual_juega", detalle: "Lo marcaste como disponible", peso: 0 };
    return auto;
  };

  // Peso de cada jugador dentro de su equipo (su índice sobre el total de los 11 mejores)
  const totalIndice = ranking.slice(0, 11).reduce((t, j) => t + j.indice, 0) || 1;
  const peso = (j) => j.indice / totalIndice;
  const visibles = ranking.filter((j, i) => i < 8 || manual[j.id]);
  const candidatos = visibles.map((j) => ({ j, e: estadoDe(j) })).filter((x) => x.e);
  const marcados = candidatos.map(({ j, e }) => ({ id: j.id, nombre: j.nombre, pos: j.pos, portero: j.portero, ...e, aporte: Math.round(peso(j) * 100), _w: peso(j) }));
  const bajas = marcados.filter((b) => b.tipo !== "regreso" && b.tipo !== "manual_juega");
  const regresos = marcados.filter((b) => b.tipo === "regreso");
  const sumar = (lista, f) => lista.reduce((t, b) => t + f(b), 0);
  const perdidaBruta = Math.min(TOPE_PERDIDA, FACTOR_BAJA * sumar(bajas, (b) => b.peso * b._w));
  const ganancia = Math.min(TOPE_REGRESO, FACTOR_REGRESO * sumar(regresos, (b) => b._w));
  const perdida = Math.round((perdidaBruta - ganancia) * 100) / 100 || 0; // negativa = el equipo mejora por regresos
  marcados.forEach((b) => delete b._w);

  return {
    ok: true,
    partidosAnalizados: usados,
    partidosTotal: partidos.length,
    clave: ranking.slice(0, 4).map((j) => {
      const e = estadoDe(j);
      return { id: j.id, nombre: j.nombre, pos: j.pos, portero: j.portero, pj: j.pj, tit: j.tit, g: j.g, a: j.a, par: j.par, conSin: conSin(j), estado: e ? { tipo: e.tipo, detalle: e.detalle } : null };
    }),
    bajas,
    regresos,
    perdida,
    // Jugadores importantes para ajustar a mano (estado automático y el que puso el usuario)
    lista: visibles.map((j) => ({ id: j.id, nombre: j.nombre, pos: j.pos, auto: estadoAuto(j)?.tipo || null, manual: manual[j.id] || null })),
    aplicados: Object.keys(manual).filter((id) => ranking.some((j) => j.id === id)).length,
  };
}

// Compara bajas y regresos de los dos equipos y dice a quién favorecen
export function ventajaPorBajas(local, visita) {
  const debil = (e) => (e?.ok ? e.perdida : 0);
  const hay = (e) => e?.ok && (e.bajas.length > 0 || e.regresos.length > 0);
  const dif = debil(local) - debil(visita);
  if ((!hay(local) && !hay(visita)) || Math.abs(dif) < 0.03) return { hacia: "ninguna", nivel: "ninguno" };
  return { hacia: dif > 0 ? "visita" : "local", nivel: Math.abs(dif) < 0.08 ? "leve" : "moderada" };
}
