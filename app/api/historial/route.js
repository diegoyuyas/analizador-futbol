import { NextResponse } from "next/server";
import { historialFD } from "@/lib/footballData";
import { historialAF } from "@/lib/apiFootball";
import { errorJson } from "@/lib/respuesta";

// GET /api/historial?fuente=fd|af&id=123  -> últimos 10 partidos terminados del equipo
export async function GET(request) {
  const p = request.nextUrl.searchParams;
  const fuente = p.get("fuente");
  const id = p.get("id") || "";
  if (!["fd", "af"].includes(fuente) || !/^\d{1,9}$/.test(id)) {
    return NextResponse.json({ ok: false, error: "Parámetros inválidos." }, { status: 400 });
  }
  try {
    const partidos = fuente === "fd" ? await historialFD(id) : await historialAF(id);
    return NextResponse.json({ ok: true, fuente, id: Number(id), partidos });
  } catch (e) {
    return errorJson(e);
  }
}
