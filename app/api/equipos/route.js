import { NextResponse } from "next/server";
import { MIN_BUSQUEDA, normalizar } from "@/lib/config";
import { buscarEquiposFD } from "@/lib/footballData";
import { buscarEquiposAF } from "@/lib/apiFootball";
import { buscarEquiposESPN } from "@/lib/espn";
import { errorJson } from "@/lib/respuesta";

// GET /api/equipos?q=real
// Orden: 1) ESPN, 2) API-Football, 3) football-data.org.
// Cada fuente solo se consulta si las anteriores dieron menos de 5 resultados o fallaron.
export async function GET(request) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 40);
  if (normalizar(q).length < MIN_BUSQUEDA) {
    return NextResponse.json(
      { ok: false, error: `Escribe al menos ${MIN_BUSQUEDA} letras.` },
      { status: 400 }
    );
  }

  const avisos = [];
  const equipos = [];
  let ultimoError = null;

  const agregar = (lista) => {
    const nombres = new Set(equipos.map((e) => normalizar(e.nombre)));
    lista.forEach((e) => {
      if (!nombres.has(normalizar(e.nombre))) equipos.push(e);
    });
  };

  const fuentes = [
    async () => agregar((await buscarEquiposESPN(q)).equipos),
    async () => agregar(await buscarEquiposAF(q)),
    async () => {
      const fd = await buscarEquiposFD(q);
      if (fd.incompleto) avisos.push("Algunas ligas europeas no cargaron; vuelve a buscar en un minuto.");
      agregar(fd.equipos);
    },
  ];

  for (const buscar of fuentes) {
    if (equipos.length >= 5) break;
    try {
      await buscar();
    } catch (e) {
      avisos.push(e.message);
      ultimoError = e;
    }
  }

  if (equipos.length === 0 && ultimoError) return errorJson(ultimoError);
  return NextResponse.json({ ok: true, equipos: equipos.slice(0, 12), avisos });
}
