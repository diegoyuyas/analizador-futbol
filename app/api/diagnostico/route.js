import { NextResponse } from "next/server";
import { estadoFD } from "@/lib/footballData";
import { estadoAF } from "@/lib/apiFootball";
import { estadoESPN } from "@/lib/espn";

export const dynamic = "force-dynamic";

// GET /api/diagnostico            -> prueba conexión y plan (no gasta requests de API-Football)
// GET /api/diagnostico?profundo=1 -> además prueba si tu plan permite la temporada actual de Liga 1 Perú (gasta 1)
export async function GET(request) {
  const profundo = request.nextUrl.searchParams.get("profundo") === "1";
  const [fd, af, espn] = await Promise.all([estadoFD(), estadoAF(profundo), estadoESPN()]);
  return NextResponse.json({ footballData: fd, apiFootball: af, espn });
}
