import { NextResponse } from "next/server";
import { historialFD } from "@/lib/footballData";
import { historialAF } from "@/lib/apiFootball";
import { historialESPN } from "@/lib/espn";
import { errorJson } from "@/lib/respuesta";

// GET /api/historial?fuente=fd|af|espn&id=123  -> últimos 10 partidos terminados del equipo
export async function GET(request) {
  const p = request.nextUrl.searchParams;
  const fuente = p.get("fuente");
  const id = p.get("id") || "";
  if (!["fd", "af", "espn"].includes(fuente) || !/^\d{1,9}$/.test(id)) {
    return NextResponse.json({ ok: false, error: "Parámetros inválidos." }, { status: 400 });
  }
  try {
    const cargar = { fd: historialFD, af: historialAF, espn: historialESPN }[fuente];
    const partidos = await cargar(id);
    return NextResponse.json({ ok: true, fuente, id: Number(id), partidos });
  } catch (e) {
    return errorJson(e);
  }
}
