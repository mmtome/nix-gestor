import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { deleteFile } from "@/lib/storage";
import { respostaDaFoto } from "@/lib/ativacao/fotos";
import { refreshAll } from "@/lib/revalidate";

/** Foto de uma ação, para quem está logado no gestor. */

type Ctx = { params: Promise<{ id: string }> };

/** ?mini=1 devolve a miniatura (480 px) para as galerias. */
export async function GET(req: Request, { params }: Ctx) {
  if (!(await getSession())) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const foto = await db.ativFoto.findUnique({ where: { id }, select: { key: true } });
  if (!foto) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return respostaDaFoto(foto.key, new URL(req.url).searchParams.get("mini") === "1");
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Entre no gestor de novo." }, { status: 401 });
  const { id } = await params;
  const foto = await db.ativFoto.findUnique({ where: { id }, include: { escala: { include: { promotora: true } } } });
  if (!foto) return NextResponse.json({ error: "Foto não encontrada." }, { status: 404 });
  await db.$transaction([
    db.ativFoto.delete({ where: { id } }),
    db.ativHistorico.create({ data: { acaoId: foto.escala.acaoId, quem: user.name, oque: "Apagou uma foto", nota: foto.escala.promotora.nome } }),
  ]);
  if (!foto.key.startsWith("exemplo:")) await deleteFile(foto.key);
  refreshAll();
  return NextResponse.json({ ok: true });
}
