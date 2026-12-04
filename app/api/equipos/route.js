import { NextResponse } from "next/server";
import { MIN_BUSQUEDA, normalizar } from "@/lib/config";
import { buscarEquiposFD } from "@/lib/footballData";
import { buscarEquiposAF } from "@/lib/apiFootball";
import { buscarEquiposESPN } from "@/lib/espn";
import { errorJson } from "@/lib/respuesta";

// GET /api/equipos?q=real
// 1) Busca en football-data.org (ligas europeas, sin costo diario).
// 2) Si hay menos de 5, completa con ESPN (Liga 1 de Perú y otras ligas, sin clave).
// 3) Si sigue habiendo menos de 5, completa con API-Football (resto del mundo).
export async function GET(request) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 40);
  if (normalizar(q).length < MIN_BUSQUEDA) {
    return NextResponse.json(
      { ok: false, error: `Escribe al menos ${MIN_BUSQUEDA} letras.` },
      { status: 400 }
    );
  }

  const avisos = [];
  let equipos = [];

  try {
    const fd = await buscarEquiposFD(q);
    equipos = fd.equipos;
    if (fd.incompleto) avisos.push("Algunas ligas europeas no cargaron; vuelve a buscar en un minuto.");
  } catch (e) {
    avisos.push(e.message);
  }

  if (equipos.length < 5) {
    try {
      const espn = await buscarEquiposESPN(q);
      const nombres = new Set(equipos.map((e) => normalizar(e.nombre)));
      espn.equipos.forEach((e) => {
        if (!nombres.has(normalizar(e.nombre))) equipos.push(e);
      });
    } catch (e) {
      avisos.push(e.message);
    }
  }

  if (equipos.length < 5) {
    try {
      const af = await buscarEquiposAF(q);
      const nombres = new Set(equipos.map((e) => normalizar(e.nombre)));
      af.forEach((e) => {
        if (!nombres.has(normalizar(e.nombre))) equipos.push(e);
      });
    } catch (e) {
      avisos.push(e.message);
      if (equipos.length === 0) return errorJson(e);
    }
  }

  return NextResponse.json({ ok: true, equipos: equipos.slice(0, 12), avisos });
}
