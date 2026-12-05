// Motor de análisis: recibe los últimos partidos de cada equipo y calcula probabilidades.
// Modelo: goles esperados de cada equipo (promedio de lo que anota y de lo que recibe el rival)
// + distribución de Poisson, mezclado con la frecuencia real de los últimos partidos.

import { alturaDe } from "./config.js";

const MAX_GOLES = 10;
const PESO_MODELO = 0.7; // 70% modelo, 30% frecuencia real

// Ventaja de jugar en casa: multiplicadores de goles esperados (local / visita) y desplazamiento en la frecuencia real.
// En altura (local acostumbrado, visita de zona baja) la ventaja es mayor.
const LOCALIA = { base: { l: 1.08, v: 0.93, frec: 0.04 }, altura: { l: 1.15, v: 0.88, frec: 0.08 } };
const EFECTO_RIVAL = 0.4; // si un equipo pierde X de potencia, el rival gana 0.4·X en goles esperados

const prom = (arr, f) => (arr.length ? arr.reduce((s, x) => s + f(x), 0) / arr.length : 0);
const dec = (n) => n.toFixed(1);
const mezcla = (modelo, real) => PESO_MODELO * modelo + (1 - PESO_MODELO) * real;

function poisson(lambda) {
  const p = [Math.exp(-lambda)];
  for (let k = 1; k <= MAX_GOLES; k++) p.push((p[k - 1] * lambda) / k);
  return p;
}

// Partidos desde la perspectiva de un equipo
function vista(partidos, id) {
  return partidos.map((p) => {
    const casa = p.local.id === id;
    const gf = casa ? p.golesLocal : p.golesVisita;
    const gc = casa ? p.golesVisita : p.golesLocal;
    return {
      fecha: p.fecha,
      casa,
      gf,
      gc,
      total: gf + gc,
      res: gf > gc ? "G" : gf < gc ? "P" : "E",
      ambos: gf > 0 && gc > 0,
    };
  });
}

// Fuerza del equipo: pesa más lo que hace en su sede (casa/fuera) si hay al menos 3 partidos ahí
function fuerza(v, comoCasa) {
  const todos = { gf: prom(v, (x) => x.gf), gc: prom(v, (x) => x.gc) };
  const sede = v.filter((x) => x.casa === comoCasa);
  if (sede.length < 3) return todos;
  const s = { gf: prom(sede, (x) => x.gf), gc: prom(sede, (x) => x.gc) };
  return { gf: 0.6 * s.gf + 0.4 * todos.gf, gc: 0.6 * s.gc + 0.4 * todos.gc };
}

function nombreDe(partidos, id, defecto) {
  for (const p of partidos) {
    if (p.local.id === id) return p.local.nombre;
    if (p.visita.id === id) return p.visita.nombre;
  }
  return defecto;
}

function diasDesde(fecha) {
  return Math.floor((Date.now() - new Date(fecha).getTime()) / 86400000);
}

// Redondea a enteros que suman exactamente 100
function porcentajes(vals) {
  const r = vals.map((v) => Math.round(v * 100));
  const dif = 100 - r.reduce((a, b) => a + b, 0);
  if (dif !== 0) r[r.indexOf(Math.max(...r))] += dif;
  return r;
}

function recordSede(v, casa) {
  const x = v.filter((m) => m.casa === casa);
  return { n: x.length, g: x.filter((m) => m.res === "G").length, e: x.filter((m) => m.res === "E").length, p: x.filter((m) => m.res === "P").length };
}

export function analizar({ partidosLocal, partidosVisita, local, visita, ajustes = {}, h2hDirecto = null }) {
  const nomL = nombreDe(partidosLocal, local.id, "Local");
  const nomV = nombreDe(partidosVisita, visita.id, "Visita");
  const vL = vista(partidosLocal, local.id);
  const vV = vista(partidosVisita, visita.id);
  const avisos = [];

  // 1) Goles esperados
  const fL = fuerza(vL, true);
  const fV = fuerza(vV, false);
  // Localía (y altura) + bajas/regresos de jugadores (pérdida neta: positiva = equipo debilitado)
  const msnmL = alturaDe(nomL);
  const enAltura = msnmL >= 2500 && alturaDe(nomV) < 1500;
  const loc = enAltura ? LOCALIA.altura : LOCALIA.base;
  const netL = ajustes.local?.perdida ?? 0;
  const netV = ajustes.visita?.perdida ?? 0;
  const lamL = Math.max(0.2, ((fL.gf + fV.gc) / 2) * loc.l * (1 - netL) * (1 + EFECTO_RIVAL * netV));
  const lamV = Math.max(0.2, ((fV.gf + fL.gc) / 2) * loc.v * (1 - netV) * (1 + EFECTO_RIVAL * netL));

  // 2) Distribución de Poisson
  const pl = poisson(lamL);
  const pv = poisson(lamV);
  let m1 = 0, mX = 0, m2 = 0, mBtts = 0, suma = 0;
  const dist = new Array(2 * MAX_GOLES + 1).fill(0);
  for (let i = 0; i <= MAX_GOLES; i++) {
    for (let j = 0; j <= MAX_GOLES; j++) {
      const p = pl[i] * pv[j];
      suma += p;
      dist[i + j] += p;
      if (i > j) m1 += p; else if (i === j) mX += p; else m2 += p;
      if (i > 0 && j > 0) mBtts += p;
    }
  }
  m1 /= suma; mX /= suma; m2 /= suma; mBtts /= suma;
  const acum = (desde, hasta) => dist.slice(desde, hasta + 1).reduce((a, b) => a + b, 0) / suma;

  // 3) Frecuencia real de los últimos partidos
  const todos = vL.concat(vV);
  const frec = (f) => todos.filter(f).length / todos.length;
  const rL = (r) => vL.filter((x) => x.res === r).length / vL.length;
  const rV = (r) => vV.filter((x) => x.res === r).length / vV.length;
  const desp = loc.frec + 0.5 * (netV - netL); // positivo = favorece al local
  const b1 = Math.max(0.02, (rL("G") + rV("P")) / 2 + desp);
  const b2 = Math.max(0.02, (rV("G") + rL("P")) / 2 - desp);
  const bX = (rL("E") + rV("E")) / 2;
  const norm = b1 + bX + b2;
  const e1 = b1 / norm, eX = bX / norm, e2 = b2 / norm;

  const [p1, pX, p2] = porcentajes([mezcla(m1, e1), mezcla(mX, eX), mezcla(m2, e2)]);
  const pct = (modelo, real) => Math.round(mezcla(modelo, real) * 100);

  const goles = {
    esperados: Number((lamL + lamV).toFixed(1)),
    menosDe2: pct(acum(0, 1), frec((x) => x.total <= 1)),
    menosDe3: pct(acum(0, 2), frec((x) => x.total <= 2)),
    de2a4: pct(acum(2, 4), frec((x) => x.total >= 2 && x.total <= 4)),
    masDe25: pct(acum(3, 20), frec((x) => x.total >= 3)),
    masDe35: pct(acum(4, 20), frec((x) => x.total >= 4)),
  };
  const opciones = [
    ["Entre 2 y 4 goles", goles.de2a4],
    ["Menos de 3 goles", goles.menosDe3],
    ["Menos de 2 goles", goles.menosDe2],
  ];
  goles.sugerido = opciones.sort((a, b) => b[1] - a[1])[0][0];
  const hubo3 = (v) => v.filter((x) => x.total >= 3).length;
  goles.explicacion =
    `${nomL} anota ${dec(prom(vL, (x) => x.gf))} y recibe ${dec(prom(vL, (x) => x.gc))} por partido; ` +
    `${nomV} anota ${dec(prom(vV, (x) => x.gf))} y recibe ${dec(prom(vV, (x) => x.gc))}. ` +
    `Se esperan unos ${dec(lamL + lamV)} goles. Hubo 3 o más goles en ${hubo3(vL)} de ${vL.length} partidos de ${nomL} ` +
    `y en ${hubo3(vV)} de ${vV.length} de ${nomV}.`;

  const ambosAnotan = Math.round(mezcla(mBtts, frec((x) => x.ambos)) * 100);

  // 4) Mejor jugada
  const ladoLocal = p1 >= p2;
  const top = Math.max(p1, p2);
  const nomTop = ladoLocal ? nomL : nomV;
  let jugada;
  if (top >= 50) {
    jugada = { tipo: ladoLocal ? "1" : "2", texto: `Gana ${nomTop}`, probabilidad: top };
  } else if (top >= 38) {
    const dc = ladoLocal ? p1 + pX : p2 + pX;
    jugada = { tipo: ladoLocal ? "1X" : "X2", texto: `${nomTop} o empate`, probabilidad: dc };
  } else {
    jugada = { tipo: "parejo", texto: "Partido parejo: sin ventaja clara", probabilidad: Math.max(p1, pX, p2) };
  }
  jugada.motivo =
    jugada.tipo === "parejo"
      ? "Ningún resultado supera el 38%. Conviene evitar el 1X2 y mirar el mercado de goles."
      : `${nomTop} tiene ${top}% de ganar; el empate suma ${pX}%.`;

  // 5) Confianza y avisos
  const n = Math.min(vL.length, vV.length);
  let puntos = 0;
  if (n >= 8) puntos += 2;
  else if (n >= 5) puntos += 1;
  else avisos.push(`Solo hay ${n} partidos recientes de uno de los equipos.`);

  const dias = Math.max(diasDesde(vL[0].fecha), diasDesde(vV[0].fecha));
  const desactualizado = dias > 75;
  if (desactualizado) {
    avisos.push(`El último partido registrado tiene ${dias} días: los datos pueden estar desactualizados.`);
  } else if (dias <= 30) {
    puntos += 1;
  }
  const orden = [p1, pX, p2].sort((a, b) => b - a);
  if (orden[0] - orden[1] >= 15) puntos += 1;

  const confianza = desactualizado ? "baja" : puntos >= 4 ? "alta" : puntos >= 2 ? "media" : "baja";

  // 6) Forma, local vs visita y H2H
  const h2h = (() => {
    let hist = null, idL = local.id;
    if (h2hDirecto?.partidos) {
      hist = h2hDirecto.partidos;
      idL = h2hDirecto.idLocal;
    } else {
      if (local.fuente !== visita.fuente) return null;
      const vistos = new Set();
      hist = partidosLocal.concat(partidosVisita).filter((p) => {
        const ids = [p.local.id, p.visita.id];
        if (!(ids.includes(local.id) && ids.includes(visita.id)) || vistos.has(p.id)) return false;
        vistos.add(p.id);
        return true;
      });
    }
    // Solo los 3 más recientes y de la temporada actual. Con ESPN la temporada ya viene filtrada;
    // en el respaldo (sin dato de temporada) se usan solo partidos de los últimos ~10 meses.
    const corte = Date.now() - 300 * 86400000;
    if (!h2hDirecto?.partidos) hist = hist.filter((p) => new Date(p.fecha).getTime() >= corte);
    hist = [...hist].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 3);
    if (hist.length === 0) return { n: 0 };
    const vh = vista(hist, idL);
    return {
      n: vh.length,
      ganaLocal: vh.filter((x) => x.res === "G").length,
      empates: vh.filter((x) => x.res === "E").length,
      ganaVisita: vh.filter((x) => x.res === "P").length,
      golesPromedio: Number(dec(prom(vh, (x) => x.total))),
      partidos: hist.map((p) => ({ fecha: p.fecha, local: p.local.nombre, visita: p.visita.nombre, gl: p.golesLocal, gv: p.golesVisita, competicion: p.competicion || "" })),
    };
  })();

  // Explicación de los ajustes aplicados
  const contexto = [
    enAltura
      ? `${nomL} juega de local en altura (aprox. ${msnmL} m): ventaja extra para el local; ${nomV} suele jugar a menor altura.`
      : `${nomL} juega de local: se le suma ventaja de localía (+8% de goles esperados; ${nomV} −7%).`,
  ];
  const fmt = (n) => `${n > 0 ? "−" : "+"}${Math.round(Math.abs(n) * 100)}%`;
  if (Math.abs(netL) >= 0.01 || Math.abs(netV) >= 0.01) {
    contexto.push(`Ajuste por bajas y regresos de jugadores: ${nomL} ${Math.abs(netL) >= 0.01 ? fmt(netL) : "sin cambio"}, ${nomV} ${Math.abs(netV) >= 0.01 ? fmt(netV) : "sin cambio"} de potencia.`);
  }

  return {
    equipos: { local: nomL, visita: nomV },
    resultado: { local: p1, empate: pX, visita: p2 },
    goles,
    ambosAnotan,
    mejorJugada: jugada,
    confianza,
    avisos,
    forma: { local: vL.slice(0, 10).map((x) => x.res), visita: vV.slice(0, 10).map((x) => x.res) },
    sede: { localEnCasa: recordSede(vL, true), visitaFuera: recordSede(vV, false) },
    h2h,
    contexto,
    base: { partidosLocal: vL.length, partidosVisita: vV.length },
  };
}
