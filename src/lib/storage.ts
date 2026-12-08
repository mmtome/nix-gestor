import "server-only";
import { writeFile, mkdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";

/**
 * Abstração de armazenamento de anexos.
 *
 * A spec (seção 3.1) previa gravar em ./uploads com abstração para S3. Serverless
 * (Vercel) não tem disco persistente: o que é escrito some no próximo cold start.
 * Então o backend é escolhido em runtime:
 *
 *   BLOB_READ_WRITE_TOKEN definido  → Vercel Blob, store PRIVADO (produção)
 *   sem token                       → disco local em ./uploads (dev e VPS)
 *
 * O store é privado de propósito: o arquivo não fica acessível por URL solta.
 * Todo download passa por /api/uploads/[key], que confere a permissão do
 * usuário na tarefa antes de servir o conteúdo.
 *
 * A `storageKey` gravada no banco distingue os dois backends pelo prefixo:
 *   "blob:<pathname>"  → Vercel Blob
 *   "<arquivo>"        → disco local
 */

const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const BLOB_PREFIX = "blob:";

export const usingBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

export const isBlobKey = (key: string) => key.startsWith(BLOB_PREFIX);
export const blobPathname = (key: string) => key.slice(BLOB_PREFIX.length);

export async function putFile(
  fileName: string,
  bytes: Buffer,
  contentType: string,
): Promise<string> {
  if (usingBlob()) {
    const { put } = await import("@vercel/blob");
    const blob = await put(fileName, bytes, {
      access: "private",
      contentType,
      addRandomSuffix: true,
    });
    return `${BLOB_PREFIX}${blob.pathname}`;
  }

  // fileName pode ter subpasta (o SAC grava em sac/aaaa/mm/).
  const destino = path.join(UPLOAD_DIR, fileName);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, bytes);
  return fileName;
}

/**
 * Grava um arquivo grande vindo de um stream (vídeo do espelho do Asana) sem
 * carregar tudo na memória. No Blob vai em partes (multipart).
 */
export async function putStream(
  fileName: string,
  body: ReadableStream<Uint8Array>,
  contentType: string,
): Promise<string> {
  if (usingBlob()) {
    const { put } = await import("@vercel/blob");
    const blob = await put(fileName, body, {
      access: "private",
      contentType,
      addRandomSuffix: true,
      multipart: true,
    });
    return `${BLOB_PREFIX}${blob.pathname}`;
  }

  const { createWriteStream } = await import("node:fs");
  const { Readable } = await import("node:stream");
  const { pipeline } = await import("node:stream/promises");
  const destino = path.join(UPLOAD_DIR, fileName);
  await mkdir(path.dirname(destino), { recursive: true });
  await pipeline(Readable.fromWeb(body as import("node:stream/web").ReadableStream), createWriteStream(destino));
  return fileName;
}

/**
 * Lê um arquivo inteiro ou um pedaço dele (cabeçalho Range), para o vídeo
 * tocar e avançar no navegador. Devolve o status (200 ou 206) e os
 * cabeçalhos de tamanho já prontos para a resposta.
 */
export async function readFileRange(
  key: string,
  range: string | null,
): Promise<{ body: ReadableStream | Uint8Array; status: 200 | 206; headers: Record<string, string> } | null> {
  if (isBlobKey(key)) {
    const { get } = await import("@vercel/blob");
    const res = await get(blobPathname(key), {
      access: "private",
      ...(range ? { headers: { range } } : {}),
    });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const headers: Record<string, string> = {
      "Content-Type": res.blob.contentType ?? "application/octet-stream",
      "Accept-Ranges": "bytes",
    };
    const tamanho = res.headers.get("content-length");
    if (tamanho) headers["Content-Length"] = tamanho;
    const parte = res.headers.get("content-range");
    if (parte) headers["Content-Range"] = parte;
    return { body: res.stream, status: parte ? 206 : 200, headers };
  }

  // Disco local (desenvolvimento).
  const { stat } = await import("node:fs/promises");
  const { createReadStream } = await import("node:fs");
  const { Readable } = await import("node:stream");
  const arquivo = path.join(UPLOAD_DIR, key);
  const info = await stat(arquivo).catch(() => null);
  if (!info) return null;
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    const inicio = m[1] ? Number(m[1]) : Math.max(0, info.size - Number(m[2]));
    const fim = m[1] && m[2] ? Math.min(Number(m[2]), info.size - 1) : info.size - 1;
    if (inicio <= fim && inicio < info.size) {
      return {
        body: Readable.toWeb(createReadStream(arquivo, { start: inicio, end: fim })) as ReadableStream,
        status: 206,
        headers: {
          "Accept-Ranges": "bytes",
          "Content-Length": String(fim - inicio + 1),
          "Content-Range": `bytes ${inicio}-${fim}/${info.size}`,
        },
      };
    }
  }
  return {
    body: Readable.toWeb(createReadStream(arquivo)) as ReadableStream,
    status: 200,
    headers: { "Accept-Ranges": "bytes", "Content-Length": String(info.size) },
  };
}

/** Apaga o arquivo; não falha se ele já não existir. */
export async function deleteFile(key: string): Promise<void> {
  try {
    if (isBlobKey(key)) {
      const { del } = await import("@vercel/blob");
      await del(blobPathname(key));
    } else {
      await unlink(path.join(UPLOAD_DIR, key));
    }
  } catch {
    // já apagado ou indisponível: nada a fazer
  }
}

/** Conteúdo do anexo, já com a permissão conferida pela rota que chama. */
export async function readAttachment(
  key: string,
): Promise<{ body: ReadableStream | Uint8Array; contentType?: string } | null> {
  if (isBlobKey(key)) {
    const { get } = await import("@vercel/blob");
    const res = await get(blobPathname(key), { access: "private" });
    if (!res?.stream) return null;
    return { body: res.stream, contentType: res.blob.contentType ?? undefined };
  }

  try {
    const buf = await readFile(path.join(UPLOAD_DIR, key));
    return { body: new Uint8Array(buf) };
  } catch {
    return null;
  }
}
