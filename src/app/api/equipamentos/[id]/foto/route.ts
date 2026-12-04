import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { deleteFile, putFile, readAttachment } from "@/lib/storage";
import { refreshAll } from "@/lib/revalidate";

/**
 * Foto do equipamento (aba Equipamentos). O store do Blob é privado: a foto
 * só sai daqui, para quem está logado no gestor. A tela já reduz a imagem
 * antes de mandar; aqui ela é girada pelo EXIF, reduzida de novo e salva em
 * JPEG, para as fotos de celular não pesarem a lista.
 */

const MAX_BYTES = 4 * 1024 * 1024; // abaixo dos 4,5 MB que a Vercel aceita no corpo
const LADO = 1600;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const { id } = await params;
  const eq = await db.equipamento.findUnique({ where: { id }, select: { fotoKey: true } });
  if (!eq?.fotoKey) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const file = await readAttachment(eq.fotoKey);
  if (!file) return NextResponse.json({ error: "arquivo indisponível" }, { status: 410 });

  return new NextResponse(file.body as BodyInit, {
    headers: {
      "Content-Type": file.contentType ?? "image/jpeg",
      // A URL leva ?v=<versão>: trocar a foto muda a URL, então pode guardar.
      "Cache-Control": "private, max-age=604800, immutable",
    },
  });
}

export async function POST(req: Request, { params }: Ctx) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Entre no gestor de novo." }, { status: 401 });

  const { id } = await params;
  const eq = await db.equipamento.findUnique({ where: { id }, select: { fotoKey: true } });
  if (!eq) return NextResponse.json({ error: "Equipamento não encontrado." }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("foto");
  if (!(file instanceof File)) return NextResponse.json({ error: "Escolha uma foto." }, { status: 400 });
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Foto acima de 4 MB. Tire outra ou reduza antes de enviar." }, { status: 413 });
  }

  let jpeg: Buffer;
  try {
    const sharp = (await import("sharp")).default;
    jpeg = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({ width: LADO, height: LADO, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
  } catch {
    return NextResponse.json({ error: "Não consegui ler essa imagem. Use uma foto JPG, PNG ou WEBP." }, { status: 415 });
  }

  const key = await putFile(`equipamentos/${id}-${randomUUID().slice(0, 8)}.jpg`, jpeg, "image/jpeg");
  await db.equipamento.update({ where: { id }, data: { fotoKey: key } });
  if (eq.fotoKey) await deleteFile(eq.fotoKey);
  refreshAll();
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Entre no gestor de novo." }, { status: 401 });

  const { id } = await params;
  const eq = await db.equipamento.findUnique({ where: { id }, select: { fotoKey: true } });
  if (!eq) return NextResponse.json({ error: "Equipamento não encontrado." }, { status: 404 });
  if (eq.fotoKey) {
    await db.equipamento.update({ where: { id }, data: { fotoKey: null } });
    await deleteFile(eq.fotoKey);
  }
  refreshAll();
  return NextResponse.json({ ok: true });
}
