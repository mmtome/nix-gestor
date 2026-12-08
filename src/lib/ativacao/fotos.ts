import "server-only";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { putFile, readAttachment } from "@/lib/storage";
import { NOME_ETAPA, type EtapaFoto } from "./regras";

/* Fotos da aba Ativação: gravar (reduzidas, em JPEG) e servir. As fotos dos
   dados de exemplo não existem no armazenamento: viram um desenho na hora. */

export const MAX_BYTES = 4 * 1024 * 1024; // abaixo dos 4,5 MB que a Vercel aceita no corpo
const LADO = 1600;
/** Limite por turno, para um link vazado não lotar o armazenamento. */
export const MAX_FOTOS_POR_TURNO = 40;

/** Gira pela orientação da câmera, reduz e converte para JPEG. Falha se o arquivo não for imagem. */
export async function prepararFoto(file: File): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  return sharp(Buffer.from(await file.arrayBuffer()))
    .rotate()
    .resize({ width: LADO, height: LADO, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

export function gravarFoto(escalaId: string, jpeg: Buffer): Promise<string> {
  return putFile(`ativacao/${escalaId}-${randomUUID().slice(0, 8)}.jpg`, jpeg, "image/jpeg");
}

const CORES: Record<string, [string, string]> = {
  montagem: ["#3b1752", "#8013a8"],
  acao: ["#13324a", "#2fa08c"],
  encerramento: ["#4a2a10", "#c88500"],
};

function desenhoDeExemplo(etapa: string): string {
  const [a, b] = CORES[etapa] ?? CORES.acao;
  const nome = NOME_ETAPA[etapa as EtapaFoto] ?? "Foto";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#g)"/>
<circle cx="640" cy="140" r="70" fill="#ffffff" opacity=".12"/>
<path d="M0 470 L220 300 L380 430 L520 320 L800 520 L800 600 L0 600 Z" fill="#000" opacity=".22"/>
<text x="48" y="96" font-family="Poppins, Arial, sans-serif" font-size="44" font-weight="700" fill="#fff">${nome}</text>
<text x="48" y="140" font-family="Poppins, Arial, sans-serif" font-size="24" fill="#fff" opacity=".75">Foto de exemplo</text>
</svg>`;
}

/** Lado da miniatura das galerias. */
const MINI = 480;

export async function respostaDaFoto(key: string, mini = false): Promise<NextResponse> {
  if (key.startsWith("exemplo:")) {
    return new NextResponse(desenhoDeExemplo(key.slice(8)), {
      headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, max-age=86400" },
    });
  }
  const file = await readAttachment(key);
  if (!file) return NextResponse.json({ error: "arquivo indisponível" }, { status: 410 });
  if (mini) {
    try {
      const sharp = (await import("sharp")).default;
      const bytes = Buffer.from(await new Response(file.body as BodyInit).arrayBuffer());
      const jpeg = await sharp(bytes).resize({ width: MINI, height: MINI, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
      return new NextResponse(new Uint8Array(jpeg), {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=604800, immutable" },
      });
    } catch {
      return NextResponse.json({ error: "miniatura indisponível" }, { status: 500 });
    }
  }
  return new NextResponse(file.body as BodyInit, {
    headers: { "Content-Type": file.contentType ?? "image/jpeg", "Cache-Control": "private, max-age=604800, immutable" },
  });
}
