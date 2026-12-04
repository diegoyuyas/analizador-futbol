import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Sirve para comprobar que el backend responde y que las keys están cargadas.
// Nunca devuelve las keys, solo si existen.
export async function GET() {
  return NextResponse.json({
    ok: true,
    apiFootballKey: Boolean(process.env.API_FOOTBALL_KEY),
    footballDataKey: Boolean(process.env.FOOTBALL_DATA_KEY),
  });
}
