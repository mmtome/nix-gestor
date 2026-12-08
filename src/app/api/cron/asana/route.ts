import { NextResponse } from "next/server";
import { sincronizarEspelho } from "@/lib/asana/espelho";

/* ============================================================================
   Leitura automática do espelho do Asana: de hora em hora, das 9h às 18h de
   Brasília, de segunda a sexta (vercel.json, em UTC: 0 12-21 * * 1-5). O
   horário foi escolhido pelo usuário para o banco (Neon) não ficar acordado
   à toa fora do expediente. A Vercel chama com o CRON_SECRET no cabeçalho.
   ========================================================================== */

export const maxDuration = 300;

function autorizado(req: Request): boolean {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return false;
  return req.headers.get("authorization") === `Bearer ${segredo}`;
}

export async function GET(req: Request) {
  if (!autorizado(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const inicio = Date.now();
  const resumos = await sincronizarEspelho({ ate: inicio + 280_000 });
  return NextResponse.json({ ok: resumos.every((r) => r.ok), segundos: Math.round((Date.now() - inicio) / 1000), resumos });
}
