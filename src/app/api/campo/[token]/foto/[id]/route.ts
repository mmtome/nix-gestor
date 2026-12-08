import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { deleteFile } from "@/lib/storage";
import { escalaDoLink } from "@/lib/ativacao/campo";
import { respostaDaFoto } from "@/lib/ativacao/fotos";
import { refreshAll } from "@/lib/revalidate";

/** A promotora vê e apaga só as fotos do próprio turno. */

type Ctx = { params: Promise<{ token: string; id: string }> };

async function fotoDoLink(token: string, id: string) {
  const foto = await db.ativFoto.findUnique({ where: { id }, include: { escala: { select: { token: true } } } });
  return foto && foto.escala.token === token ? foto : null;
}

export async function GET(_req: Request, { params }: Ctx) {
  const { token, id } = await params;
  const foto = await fotoDoLink(token, id);
  if (!foto) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return respostaDaFoto(foto.key);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { token, id } = await params;
  try {
    await escalaDoLink(token, "editar");
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Link inválido." }, { status: 403 });
  }
  const foto = await fotoDoLink(token, id);
  if (!foto) return NextResponse.json({ error: "Foto não encontrada." }, { status: 404 });
  await db.ativFoto.delete({ where: { id } });
  if (!foto.key.startsWith("exemplo:")) await deleteFile(foto.key);
  refreshAll();
  return NextResponse.json({ ok: true });
}
