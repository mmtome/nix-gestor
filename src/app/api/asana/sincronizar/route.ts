import { NextResponse, after } from "next/server";
import { getSession } from "@/lib/auth";
import { assertProjectAccess } from "@/lib/permissions";
import { sincronizarEspelho, RELER_VIVAS_MS } from "@/lib/asana/espelho";

/**
 * Botão "Atualizar agora" do Calendário: lê o Asana deste projeto já (até
 * ~50 s, relendo as peças em andamento mesmo que lidas há pouco) e devolve o
 * resumo. Depois da resposta, continua em segundo plano até ~4,5 min com o
 * resto (peças antigas e cópia dos arquivos).
 */

export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Entre no gestor de novo." }, { status: 401 });

  const corpo = (await req.json().catch(() => ({}))) as { projectId?: unknown };
  const projectId = typeof corpo.projectId === "string" ? corpo.projectId : "";
  try {
    await assertProjectAccess(user, projectId, false);
  } catch {
    return NextResponse.json({ error: "Projeto não encontrado ou sem acesso." }, { status: 403 });
  }

  const inicio = Date.now();
  const [r] = await sincronizarEspelho({ projectId, ate: inicio + 50_000, releituraMs: 60_000 });
  if (!r) return NextResponse.json({ error: "O Asana não está conectado ou este projeto não está ligado a ele." }, { status: 400 });

  if (r.ok && (r.faltamLer > 0 || r.faltamCopiar > 0)) {
    after(() => sincronizarEspelho({ projectId, ate: inicio + 280_000, releituraMs: RELER_VIVAS_MS }).then(() => undefined));
  }
  return NextResponse.json(r);
}
