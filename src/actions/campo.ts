"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { refreshAll } from "@/lib/revalidate";
import { TIPOS_OCORRENCIA } from "@/lib/ativacao/regras";
import { escalaDoLink } from "@/lib/ativacao/campo";

/* ============================================================================
   App de campo da promotora (/campo/<token>). Sem login: o link é a chave.
   Check-in vale no dia da ação e no dia seguinte (evento que vira a noite);
   números, fotos e ocorrências podem ser corrigidos até 2 dias depois.
   ========================================================================== */

type Resultado = { ok: true } | { ok: false; erro: string };

const falha = (e: unknown): Resultado => ({
  ok: false,
  erro: e instanceof z.ZodError ? (e.issues[0]?.message ?? "Dados inválidos.") : e instanceof Error ? e.message : String(e),
});

export async function campoCheckin(input: { token: string; lat?: number | null; lng?: number | null; precisao?: number | null }): Promise<Resultado> {
  try {
    const d = z
      .object({
        token: z.string(),
        lat: z.number().min(-90).max(90).nullable().optional(),
        lng: z.number().min(-180).max(180).nullable().optional(),
        precisao: z.number().min(0).max(100_000).nullable().optional(),
      })
      .parse(input);
    const e = await escalaDoLink(d.token, "checkin");
    if (e.checkinEm) return { ok: true };
    await db.$transaction([
      db.ativEscala.update({
        where: { id: e.id },
        data: { checkinEm: new Date(), checkinLat: d.lat ?? null, checkinLng: d.lng ?? null, checkinPrecisao: d.precisao ?? null },
      }),
      db.ativHistorico.create({
        data: { acaoId: e.acaoId, quem: e.promotora.nome, oque: "Fez check-in pelo app", nota: d.lat === null || d.lat === undefined ? "Sem localização" : "" },
      }),
    ]);
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function campoCheckout(token: string): Promise<Resultado> {
  try {
    const e = await escalaDoLink(token, "editar");
    if (!e.checkinEm) throw new Error("Faça o check-in antes de encerrar.");
    if (e.checkoutEm) return { ok: true };
    await db.$transaction(async (tx) => {
      await tx.ativEscala.update({ where: { id: e.id }, data: { checkoutEm: new Date() } });
      await tx.ativHistorico.create({ data: { acaoId: e.acaoId, quem: e.promotora.nome, oque: "Encerrou o turno pelo app" } });
      // A equipe inteira encerrou: a ação vira realizada sozinha. Quem ainda não
      // chegou também conta como aberto; se alguém faltou, o gestor marca à mão.
      const abertas = await tx.ativEscala.count({ where: { acaoId: e.acaoId, checkoutEm: null } });
      if (!abertas && e.acao.situacao === "aprovada") {
        await tx.ativAcao.update({ where: { id: e.acaoId }, data: { situacao: "realizada" } });
        await tx.ativHistorico.create({
          data: { acaoId: e.acaoId, quem: "App de campo", oque: "Marcou como realizada", de: "Aprovada", para: "Realizada", nota: "A equipe em campo encerrou." },
        });
      }
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

const contagem = z.number().int("Use números inteiros.").min(0, "Não use números negativos.").max(1_000_000);

export async function campoResultado(input: {
  token: string;
  abordagens: number;
  amostras: number;
  vendas: number;
  leads: number;
  aceitacao: number | null;
  observacao: string;
}): Promise<Resultado> {
  try {
    const d = z
      .object({
        token: z.string(),
        abordagens: contagem,
        amostras: contagem,
        vendas: contagem,
        leads: contagem,
        aceitacao: z.number().int().min(1).max(5).nullable(),
        observacao: z.string().trim().max(2000, "Observação muito longa."),
      })
      .parse(input);
    const e = await escalaDoLink(d.token, "editar");
    if (!e.checkinEm) throw new Error("Faça o check-in antes de registrar os números.");
    await db.ativEscala.update({
      where: { id: e.id },
      data: { abordagens: d.abordagens, amostras: d.amostras, vendas: d.vendas, leads: d.leads, aceitacao: d.aceitacao, observacao: d.observacao },
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function campoOcorrencia(input: { token: string; tipo: string; texto: string }): Promise<Resultado> {
  try {
    const d = z
      .object({
        token: z.string(),
        tipo: z.enum(TIPOS_OCORRENCIA, { message: "Escolha o tipo da ocorrência." }),
        texto: z.string().trim().max(1000, "Texto muito longo."),
      })
      .parse(input);
    const e = await escalaDoLink(d.token, "editar");
    await db.$transaction([
      db.ativOcorrencia.create({ data: { escalaId: e.id, tipo: d.tipo, texto: d.texto } }),
      db.ativHistorico.create({ data: { acaoId: e.acaoId, quem: e.promotora.nome, oque: "Registrou uma ocorrência", nota: `${d.tipo}${d.texto ? ` · ${d.texto}` : ""}` } }),
    ]);
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** O app está aberto: marca "visto agora" (no máximo uma gravação por minuto). Sem resposta. */
export async function campoPresenca(token: string): Promise<void> {
  if (typeof token !== "string" || token.length < 16 || token.length > 64) return;
  try {
    await db.ativEscala.updateMany({
      where: { token, OR: [{ vistoEm: null }, { vistoEm: { lt: new Date(Date.now() - 60_000) } }] },
      data: { vistoEm: new Date() },
    });
  } catch {
    // presença é só informativa
  }
}
