import { NextResponse } from "next/server";

export function errorJson(e) {
  const status = e?.status && Number.isInteger(e.status) ? e.status : 500;
  return NextResponse.json({ ok: false, error: e?.message || "Error inesperado" }, { status });
}
