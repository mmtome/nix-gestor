import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { escalaDoLink } from "@/lib/ativacao/campo";
import { MAX_BYTES, MAX_FOTOS_POR_TURNO, gravarFoto, prepararFoto } from "@/lib/ativacao/fotos";
import { ETAPAS_FOTO } from "@/lib/ativacao/regras";
import { refreshAll } from "@/lib/revalidate";

/** Foto tirada pela promotora no app de campo (montagem, ação ou encerramento). */

type Ctx = { params: Promise<{ token: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { token } = await params;
  let escala;
  try {
    escala = await escalaDoLink(token, "editar");
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Link inválido." }, { status: 403 });
  }
  if (!escala.checkinEm) return NextResponse.json({ error: "Faça o check-in antes de mandar fotos." }, { status: 409 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("foto");
  const etapa = String(form?.get("etapa") ?? "");
  if (!(ETAPAS_FOTO as readonly string[]).includes(etapa)) return NextResponse.json({ error: "Escolha a etapa da foto." }, { status: 400 });
  if (!(file instanceof File)) return NextResponse.json({ error: "Escolha uma foto." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Foto acima de 4 MB. Tire outra." }, { status: 413 });
  const ja = await db.ativFoto.count({ where: { escalaId: escala.id } });
  if (ja >= MAX_FOTOS_POR_TURNO) return NextResponse.json({ error: `Limite de ${MAX_FOTOS_POR_TURNO} fotos por turno.` }, { status: 409 });

  let jpeg: Buffer;
  try {
    jpeg = await prepararFoto(file);
  } catch (e) {
    console.error("[ativacao] foto ilegível", file.type, file.size, e);
    return NextResponse.json({ error: "Não consegui ler essa imagem. Tire a foto de novo." }, { status: 415 });
  }
  let key: string;
  try {
    key = await gravarFoto(escala.id, jpeg);
  } catch (e) {
    console.error("[ativacao] falha ao guardar foto", e);
    return NextResponse.json({ error: "Não consegui guardar a foto agora. Tente de novo em instantes." }, { status: 502 });
  }
  const foto = await db.ativFoto.create({ data: { escalaId: escala.id, etapa, key } });
  refreshAll();
  return NextResponse.json({ ok: true, id: foto.id });
}
