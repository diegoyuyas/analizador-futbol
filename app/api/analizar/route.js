import { NextResponse } from "next/server";
import { historialFD } from "@/lib/footballData";
import { historialAF } from "@/lib/apiFootball";
import { historialESPN } from "@/lib/espn";
import { analizar } from "@/lib/analisis";
import { errorJson } from "@/lib/respuesta";

// GET /api/analizar?lf=fd&li=57&vf=af&vi=2429
// lf/li = fuente e id del equipo local; vf/vi = fuente e id del equipo visita.
// Solo aquí se consulta la API (cuando el usuario pulsa "Analizar").
export async function GET(request) {
  const p = request.nextUrl.searchParams;
  const lf = p.get("lf"), vf = p.get("vf");
  const li = p.get("li") || "", vi = p.get("vi") || "";
  const valido = (f, id) => ["fd", "af", "espn"].includes(f) && /^\d{1,9}$/.test(id);
  if (!valido(lf, li) || !valido(vf, vi)) {
    return NextResponse.json({ ok: false, error: "Parámetros inválidos." }, { status: 400 });
  }
  if (lf === vf && li === vi) {
    return NextResponse.json({ ok: false, error: "Elige dos equipos distintos." }, { status: 400 });
  }

  const cargar = (f, id) => ({ fd: historialFD, af: historialAF, espn: historialESPN }[f](id));
  const [rl, rv] = await Promise.allSettled([cargar(lf, li), cargar(vf, vi)]);
  if (rl.status === "rejected") return errorJson(Object.assign(rl.reason, { message: `Local: ${rl.reason.message}` }));
  if (rv.status === "rejected") return errorJson(Object.assign(rv.reason, { message: `Visita: ${rv.reason.message}` }));
  if (rl.value.length === 0 || rv.value.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No hay partidos recientes de uno de los equipos para analizar." },
      { status: 404 }
    );
  }

  const local = { id: Number(li), fuente: lf };
  const visita = { id: Number(vi), fuente: vf };
  const analisis = analizar({ partidosLocal: rl.value, partidosVisita: rv.value, local, visita });
  return NextResponse.json({ ok: true, analisis });
}
