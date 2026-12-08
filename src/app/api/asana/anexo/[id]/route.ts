import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { assertProjectAccess } from "@/lib/permissions";
import { readFileRange } from "@/lib/storage";

/**
 * Arquivo copiado do Asana (espelho). O Blob é privado: o arquivo só sai
 * daqui, para quem está logado e tem acesso ao projeto. Aceita Range, para o
 * vídeo tocar e avançar. ?mini=1 = miniatura da imagem; ?baixar=1 = download.
 */

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Entre no gestor de novo." }, { status: 401 });

  const { id } = await params;
  const a = await db.asanaAnexo.findUnique({
    where: { id },
    select: { nome: true, tipoMime: true, arquivoKey: true, miniKey: true, peca: { select: { projectId: true } } },
  });
  if (!a) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  try {
    await assertProjectAccess(user, a.peca.projectId, false);
  } catch {
    return NextResponse.json({ error: "Sem acesso a este projeto." }, { status: 403 });
  }

  const url = new URL(req.url);
  const mini = url.searchParams.get("mini") === "1" && !!a.miniKey;
  const key = mini ? a.miniKey : a.arquivoKey;
  if (!key) return NextResponse.json({ error: "Este arquivo ainda não foi copiado do Asana." }, { status: 404 });

  const arquivo = await readFileRange(key, mini ? null : req.headers.get("range"));
  if (!arquivo) return NextResponse.json({ error: "Arquivo indisponível." }, { status: 410 });

  const nome = encodeURIComponent(a.nome);
  return new NextResponse(arquivo.body as BodyInit, {
    status: arquivo.status,
    headers: {
      ...arquivo.headers,
      "Content-Type": mini ? "image/jpeg" : (a.tipoMime ?? arquivo.headers["Content-Type"] ?? "application/octet-stream"),
      "Content-Disposition": `${url.searchParams.get("baixar") === "1" ? "attachment" : "inline"}; filename*=UTF-8''${nome}`,
      // A cópia nunca muda (arquivo novo no Asana = anexo novo): pode guardar.
      "Cache-Control": "private, max-age=604800, immutable",
    },
  });
}
