import { NextResponse } from "next/server";
import { resolverEquipoESPN, analizarEquipoESPN, ventajaPorBajas } from "@/lib/jugadores";

export const maxDuration = 30;

// GET /api/jugadores?lf=espn&li=2685&ln=Universitario&vf=espn&vi=2672&vn=Alianza%20Lima
// Jugadores clave de cada equipo (últimos 10 partidos) y posibles bajas. Solo con datos de ESPN.
export async function GET(request) {
  const p = request.nextUrl.searchParams;
  const ok = (f, id) => ["fd", "af", "espn"].includes(f) && /^\d{1,9}$/.test(id || "");
  if (!ok(p.get("lf"), p.get("li")) || !ok(p.get("vf"), p.get("vi"))) {
    return NextResponse.json({ ok: false, error: "Parámetros inválidos." }, { status: 400 });
  }
  const limite = Date.now() + 20000;
  const lado = async (f, id, nombre) => {
    try {
      const eq = await resolverEquipoESPN(f, id, (nombre || "").slice(0, 80));
      if (!eq) return { ok: false, motivo: "No encontré al equipo en ESPN." };
      return { nombre: eq.nombre, ...(await analizarEquipoESPN(eq, limite)) };
    } catch (e) {
      return { ok: false, motivo: e.message || "No se pudo obtener los jugadores." };
    }
  };
  const [local, visita] = await Promise.all([
    lado(p.get("lf"), p.get("li"), p.get("ln")),
    lado(p.get("vf"), p.get("vi"), p.get("vn")),
  ]);
  return NextResponse.json({ ok: true, local, visita, ventaja: ventajaPorBajas(local, visita) });
}
