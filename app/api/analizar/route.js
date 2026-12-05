import { NextResponse } from "next/server";
import { historialConRespaldo, NOMBRE_FUENTE } from "@/lib/respaldo";
import { analizar } from "@/lib/analisis";
import { resolverEquipoESPN, analizarEquipoESPN, ventajaPorBajas, parseManual } from "@/lib/jugadores";
import { enfrentamientosESPN } from "@/lib/espn";
import { errorJson } from "@/lib/respuesta";

export const maxDuration = 40;

// GET /api/analizar?lf=espn&li=2685&ln=Universitario&vf=espn&vi=2672&vn=Alianza%20Lima
// lf/li/ln = fuente, id y nombre del equipo local; vf/vi/vn = lo mismo de la visita.
// Partidos: ESPN, luego API-Football y luego football-data.org.
// ml / mv = cambios manuales de jugadores del local / visita ("ID:b,ID:j").
// Además (con datos de ESPN): jugadores clave, bajas y regresos (influyen en el porcentaje) y últimos enfrentamientos directos de la temporada actual.
export async function GET(request) {
  const p = request.nextUrl.searchParams;
  const lf = p.get("lf"), vf = p.get("vf");
  const li = p.get("li") || "", vi = p.get("vi") || "";
  const ln = (p.get("ln") || "").slice(0, 80), vn = (p.get("vn") || "").slice(0, 80);
  const valido = (f, id) => ["fd", "af", "espn"].includes(f) && /^\d{1,9}$/.test(id);
  if (!valido(lf, li) || !valido(vf, vi)) {
    return NextResponse.json({ ok: false, error: "Parámetros inválidos." }, { status: 400 });
  }
  if (lf === vf && li === vi) {
    return NextResponse.json({ ok: false, error: "Elige dos equipos distintos." }, { status: 400 });
  }

  // Jugadores (ESPN): opcional; si falla, el análisis sigue sin ese ajuste
  const limite = Date.now() + 15000;
  const manualL = parseManual(p.get("ml")), manualV = parseManual(p.get("mv"));
  const lado = async (f, id, nombre, manual) => {
    try {
      const eq = await resolverEquipoESPN(f, id, nombre);
      if (!eq) return { eq: null, datos: { ok: false, motivo: "No encontré al equipo en ESPN." } };
      return { eq, datos: { nombre: eq.nombre, ...(await analizarEquipoESPN(eq, limite, manual)) } };
    } catch (e) {
      return { eq: null, datos: { ok: false, motivo: e.message || "No se pudieron obtener los jugadores." } };
    }
  };

  const [rl, rv, jl, jv] = await Promise.all([
    historialConRespaldo({ fuente: lf, id: li, nombre: ln }).then((v) => ({ v }), (e) => ({ e })),
    historialConRespaldo({ fuente: vf, id: vi, nombre: vn }).then((v) => ({ v }), (e) => ({ e })),
    lado(lf, li, ln, manualL),
    lado(vf, vi, vn, manualV),
  ]);
  if (rl.e) return errorJson(Object.assign(rl.e, { message: `Local: ${rl.e.message}` }));
  if (rv.e) return errorJson(Object.assign(rv.e, { message: `Visita: ${rv.e.message}` }));

  // Últimos 3 enfrentamientos directos de la temporada actual (ESPN)
  let h2hDirecto = null;
  if (jl.eq && jv.eq) {
    try {
      h2hDirecto = { partidos: await enfrentamientosESPN(jl.eq.id, jv.eq.id, 3), idLocal: jl.eq.id };
    } catch {
      h2hDirecto = null; // se usa el cálculo con los partidos ya cargados
    }
  }

  // El análisis usa el ID y la fuente con las que realmente se obtuvieron los partidos
  const local = { id: rl.v.id, fuente: rl.v.fuente };
  const visita = { id: rv.v.id, fuente: rv.v.fuente };
  const analisis = analizar({
    partidosLocal: rl.v.partidos,
    partidosVisita: rv.v.partidos,
    local,
    visita,
    ajustes: { local: jl.datos.ok ? jl.datos : null, visita: jv.datos.ok ? jv.datos : null },
    h2hDirecto,
  });
  analisis.jugadores = { local: jl.datos, visita: jv.datos, ventaja: ventajaPorBajas(jl.datos, jv.datos) };
  const cambios = (jl.datos.aplicados || 0) + (jv.datos.aplicados || 0);
  if (cambios > 0) {
    analisis.contexto.push(`Se aplicaron ${cambios} ${cambios === 1 ? "cambio manual" : "cambios manuales"} de jugadores (solo para este partido).`);
  }
  if (!jl.datos.ok && !jv.datos.ok) {
    analisis.avisos.push("No hay datos de jugadores en ESPN para estos equipos: las bajas no se pudieron considerar.");
  } else if (!jl.datos.ok || !jv.datos.ok) {
    analisis.avisos.push(`Solo se pudieron considerar las bajas de ${jl.datos.ok ? analisis.equipos.local : analisis.equipos.visita}.`);
  }

  [[ln || analisis.equipos.local, local], [vn || analisis.equipos.visita, visita]].forEach(([nombre, f]) => {
    if (f.fuente !== "espn") {
      analisis.avisos.push(`Los partidos de ${nombre} vienen de ${NOMBRE_FUENTE[f.fuente]} porque ESPN no los entregó.`);
    }
  });
  return NextResponse.json({ ok: true, analisis });
}
