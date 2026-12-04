import { NextResponse } from "next/server";
import { sondearJugadores } from "@/lib/espn";

// GET /api/diagnostico/jugadores?equipo=2672&liga=per.1[&crudo=1]
// equipo = ID de ESPN (sale en /api/equipos?q=alianza); liga = código de ESPN (per.1 Liga 1, esp.1 La Liga, eng.1 Premier)
export async function GET(request) {
  const p = request.nextUrl.searchParams;
  const equipo = p.get("equipo") || "";
  const liga = p.get("liga") || "per.1";
  if (!/^\d{1,9}$/.test(equipo) || !/^[a-z0-9.]{3,40}$/.test(liga)) {
    return NextResponse.json({ ok: false, error: "Parámetros inválidos: usa ?equipo=ID&liga=per.1" }, { status: 400 });
  }
  const datos = await sondearJugadores(equipo, liga, p.get("crudo") === "1");
  return NextResponse.json({ ok: true, ...datos });
}
