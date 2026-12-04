import { NextResponse } from "next/server";
import { historialConRespaldo, NOMBRE_FUENTE } from "@/lib/respaldo";
import { analizar } from "@/lib/analisis";
import { errorJson } from "@/lib/respuesta";

// GET /api/analizar?lf=espn&li=2672&ln=Alianza%20Lima&vf=fd&vi=57&vn=Arsenal
// lf/li/ln = fuente, id y nombre del equipo local; vf/vi/vn = lo mismo de la visita.
// Los partidos se piden primero a ESPN; si falla, a API-Football; y si también falla, a football-data.org.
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

  const [rl, rv] = await Promise.allSettled([
    historialConRespaldo({ fuente: lf, id: li, nombre: ln }),
    historialConRespaldo({ fuente: vf, id: vi, nombre: vn }),
  ]);
  if (rl.status === "rejected") return errorJson(Object.assign(rl.reason, { message: `Local: ${rl.reason.message}` }));
  if (rv.status === "rejected") return errorJson(Object.assign(rv.reason, { message: `Visita: ${rv.reason.message}` }));

  // El análisis usa el ID y la fuente con las que realmente se obtuvieron los partidos
  const local = { id: rl.value.id, fuente: rl.value.fuente };
  const visita = { id: rv.value.id, fuente: rv.value.fuente };
  const analisis = analizar({ partidosLocal: rl.value.partidos, partidosVisita: rv.value.partidos, local, visita });

  [[ln || analisis.equipos.local, local], [vn || analisis.equipos.visita, visita]].forEach(([nombre, f]) => {
    if (f.fuente !== "espn") {
      analisis.avisos.push(`Los partidos de ${nombre} vienen de ${NOMBRE_FUENTE[f.fuente]} porque ESPN no los entregó.`);
    }
  });
  return NextResponse.json({ ok: true, analisis });
}
