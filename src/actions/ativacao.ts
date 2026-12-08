"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser, type SessionUser } from "@/lib/auth";
import { deleteFile } from "@/lib/storage";
import { refreshAll } from "@/lib/revalidate";
import {
  CATEGORIAS,
  COMANDOS,
  NOME_SITUACAO,
  comandosPossiveis,
  TIPOS_PIX,
  cnpjValido,
  cpfValido,
  diaValido,
  ehSituacao,
  erroNaChavePix,
  horaValida,
  lerCoordenadas,
  lerReais,
  mostrarDia,
  paraData,
  reais,
  type Comando,
} from "@/lib/ativacao/regras";
import { gerarDadosDeExemplo } from "@/lib/ativacao/exemplo";

/* ============================================================================
   Ações da aba Ativação. Todo usuário logado cria ações, escala a equipe e
   lança custos; aprovar, reprovar e excluir cadastros com histórico é só
   para administrador. Toda mudança na ação entra no histórico dela.
   ========================================================================== */

type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const falha = (e: unknown) => ({
  ok: false as const,
  erro: e instanceof z.ZodError ? (e.issues[0]?.message ?? "Dados inválidos.") : e instanceof Error ? e.message : String(e),
});

const texto = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);
const idOuNulo = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));
const inteiroOuNulo = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) {
      ctx.addIssue({ code: "custom", message: "Use um número inteiro." });
      return z.NEVER;
    }
    return Math.round(n);
  });

function dinheiro(rotulo: string) {
  return z
    .string()
    .optional()
    .transform((v, ctx) => {
      const c = lerReais(v ?? "");
      if (c !== null && (Number.isNaN(c) || c < 0)) {
        ctx.addIssue({ code: "custom", message: `${rotulo}: escreva só o valor, como 1.500,00.` });
        return z.NEVER;
      }
      return c;
    });
}

const exigirAdmin = (u: SessionUser, oque: string) => {
  if (u.role !== "ADMIN") throw new Error(`Só administradores podem ${oque}.`);
};

async function historico(
  tx: Prisma.TransactionClient,
  acaoId: string,
  quem: string,
  oque: string,
  extra: { de?: string | null; para?: string | null; nota?: string } = {},
) {
  await tx.ativHistorico.create({ data: { acaoId, quem, oque, de: extra.de ?? null, para: extra.para ?? null, nota: extra.nota ?? "" } });
}

const novoToken = async () => randomBytes(18).toString("base64url");

/* -------------------------------------------------------------------------- */
/* Ação                                                                        */
/* -------------------------------------------------------------------------- */

const esquemaAcao = z.object({
  id: z.string().min(1).optional(),
  titulo: texto(120).min(2, "Dê um nome à ação (ex.: Estande na arena)."),
  eventoId: idOuNulo,
  marcaId: idOuNulo,
  local: texto(160),
  cidade: texto(80),
  uf: texto(2).transform((v) => v.toUpperCase()),
  dia: z.string().refine(diaValido, "Informe a data da ação."),
  inicio: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || horaValida(v), "Horário de início inválido."),
  fim: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || horaValida(v), "Horário de fim inválido."),
  coordenadas: z.string().trim().max(60).optional(),
  publicoEstimado: inteiroOuNulo,
  metaAbordagens: inteiroOuNulo,
  investimento: dinheiro("Investimento previsto"),
  descricao: texto(4000),
  responsavelId: idOuNulo,
  enviar: z.boolean().optional(),
});

export async function salvarAcao(input: z.input<typeof esquemaAcao>): Promise<Resultado<{ id: string }>> {
  try {
    const user = await requireUser();
    const d = esquemaAcao.parse(input);
    let coords: { lat: number; lng: number } | null = null;
    if (d.coordenadas) {
      coords = lerCoordenadas(d.coordenadas);
      if (!coords) throw new Error("Localização: cole as coordenadas do Google Maps, como -19.7472, -47.9381.");
    }
    const dados = {
      titulo: d.titulo,
      eventoId: d.eventoId,
      marcaId: d.marcaId,
      local: d.local,
      cidade: d.cidade,
      uf: d.uf,
      data: paraData(d.dia),
      inicio: d.inicio,
      fim: d.fim,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      publicoEstimado: d.publicoEstimado,
      metaAbordagens: d.metaAbordagens,
      investimentoCentavos: d.investimento,
      descricao: d.descricao,
      responsavelId: d.responsavelId,
    };

    const id = await db.$transaction(async (tx) => {
      if (!d.id) {
        const nova = await tx.ativAcao.create({
          data: { ...dados, situacao: d.enviar ? "pendente" : "rascunho", criadoPor: user.name },
        });
        await historico(tx, nova.id, user.name, "Criou a ação");
        if (d.enviar) await historico(tx, nova.id, user.name, COMANDOS.enviar.verbo, { de: "Rascunho", para: NOME_SITUACAO.pendente });
        return nova.id;
      }
      const atual = await tx.ativAcao.findUnique({ where: { id: d.id } });
      if (!atual) throw new Error("Ação não encontrada. Recarregue a página.");
      const livre = ["rascunho", "ajuste", "pendente"].includes(atual.situacao);
      if (!livre && user.role !== "ADMIN") {
        throw new Error(`A ação está ${NOME_SITUACAO[ehSituacao(atual.situacao) ? atual.situacao : "rascunho"].toLowerCase()}: só administradores editam agora.`);
      }
      const mudouValor = (atual.investimentoCentavos ?? null) !== (d.investimento ?? null);
      await tx.ativAcao.update({ where: { id: d.id }, data: dados });
      await historico(tx, d.id, user.name, "Editou a ação", {
        nota: mudouValor ? `Investimento previsto: ${reais(atual.investimentoCentavos)} → ${reais(d.investimento)}` : "",
      });
      if (d.enviar && ["rascunho", "ajuste"].includes(atual.situacao)) {
        await tx.ativAcao.update({ where: { id: d.id }, data: { situacao: "pendente" } });
        await historico(tx, d.id, user.name, COMANDOS.enviar.verbo, {
          de: NOME_SITUACAO[atual.situacao as "rascunho" | "ajuste"],
          para: NOME_SITUACAO.pendente,
        });
      }
      return d.id;
    });
    refreshAll();
    return { ok: true, id };
  } catch (e) {
    return falha(e);
  }
}

/** Enviar, aprovar, reprovar, pedir ajuste, realizar, cancelar… */
export async function mudarSituacao(input: { id: string; comando: Comando; nota?: string; publicoReal?: number | string | null }): Promise<Resultado> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        id: z.string().min(1),
        comando: z.enum(Object.keys(COMANDOS) as [Comando, ...Comando[]]),
        nota: texto(1000).optional().default(""),
        publicoReal: inteiroOuNulo,
      })
      .parse(input);
    const cmd = COMANDOS[d.comando];
    if (cmd.pedeNota && !d.nota) throw new Error("Escreva o motivo: ele fica no histórico e quem criou a ação vê.");

    await db.$transaction(async (tx) => {
      const atual = await tx.ativAcao.findUnique({ where: { id: d.id } });
      if (!atual || !ehSituacao(atual.situacao)) throw new Error("Ação não encontrada. Recarregue a página.");
      if (!comandosPossiveis(atual.situacao, user.role === "ADMIN").includes(d.comando)) {
        if (cmd.soAdmin && user.role !== "ADMIN") throw new Error("Só administradores aprovam, reprovam ou pedem ajuste.");
        throw new Error(`Não dá para “${cmd.rotulo.toLowerCase()}” uma ação ${NOME_SITUACAO[atual.situacao].toLowerCase()}. Recarregue a página.`);
      }
      await tx.ativAcao.update({
        where: { id: d.id },
        data: { situacao: cmd.para, ...(d.comando === "realizar" && d.publicoReal !== null ? { publicoReal: d.publicoReal } : {}) },
      });
      await historico(tx, d.id, user.name, cmd.verbo, { de: NOME_SITUACAO[atual.situacao], para: NOME_SITUACAO[cmd.para], nota: d.nota });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** Corrige o público que esteve na ação (fica no histórico). */
export async function salvarPublicoReal(input: { id: string; publicoReal: number | string | null }): Promise<Resultado> {
  try {
    const user = await requireUser();
    const d = z.object({ id: z.string().min(1), publicoReal: inteiroOuNulo }).parse(input);
    await db.$transaction(async (tx) => {
      const atual = await tx.ativAcao.findUnique({ where: { id: d.id }, select: { publicoReal: true } });
      if (!atual) throw new Error("Ação não encontrada.");
      await tx.ativAcao.update({ where: { id: d.id }, data: { publicoReal: d.publicoReal } });
      await historico(tx, d.id, user.name, "Corrigiu o público", {
        de: atual.publicoReal?.toLocaleString("pt-BR") ?? "—",
        para: d.publicoReal?.toLocaleString("pt-BR") ?? "—",
      });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** Apaga a ação inteira (fotos incluídas). Só administrador. */
export async function excluirAcao(id: string): Promise<Resultado> {
  try {
    const user = await requireUser();
    exigirAdmin(user, "excluir ações");
    const fotos = await db.ativFoto.findMany({ where: { escala: { acaoId: id } }, select: { key: true } });
    await db.ativAcao.delete({ where: { id } });
    for (const f of fotos) if (!f.key.startsWith("exemplo:")) await deleteFile(f.key);
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** Copia a ação para outro dia (mesma equipe não vai junto). */
export async function duplicarAcao(input: { id: string; dia: string }): Promise<Resultado<{ id: string }>> {
  try {
    const user = await requireUser();
    const d = z.object({ id: z.string().min(1), dia: z.string().refine(diaValido, "Escolha a nova data.") }).parse(input);
    const id = await db.$transaction(async (tx) => {
      const a = await tx.ativAcao.findUnique({ where: { id: d.id } });
      if (!a) throw new Error("Ação não encontrada.");
      const nova = await tx.ativAcao.create({
        data: {
          titulo: a.titulo,
          eventoId: a.eventoId,
          marcaId: a.marcaId,
          local: a.local,
          cidade: a.cidade,
          uf: a.uf,
          data: paraData(d.dia),
          inicio: a.inicio,
          fim: a.fim,
          lat: a.lat,
          lng: a.lng,
          publicoEstimado: a.publicoEstimado,
          metaAbordagens: a.metaAbordagens,
          investimentoCentavos: a.investimentoCentavos,
          descricao: a.descricao,
          responsavelId: a.responsavelId,
          criadoPor: user.name,
          situacao: "rascunho",
        },
      });
      await historico(tx, nova.id, user.name, "Criou a ação como cópia", { nota: `Copiada de “${a.titulo}”` });
      return nova.id;
    });
    refreshAll();
    return { ok: true, id };
  } catch (e) {
    return falha(e);
  }
}

const diaDaData = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
const horaOpcional = (rotulo: string) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v ? v : null))
    .refine((v) => v === undefined || v === null || horaValida(v), `Horário de ${rotulo} inválido.`);

/**
 * Muda o dia (e, se vier, o horário) da ação. Equipe, links do app, fotos e
 * lançamentos continuam com ela. Depois de aprovada, só administrador muda;
 * ação encerrada (realizada, não realizada, cancelada, reprovada) não muda.
 */
export async function moverAcao(input: { id: string; dia: string; inicio?: string | null; fim?: string | null }): Promise<Resultado> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        id: z.string().min(1),
        dia: z.string().refine(diaValido, "Escolha o novo dia."),
        inicio: horaOpcional("início"),
        fim: horaOpcional("fim"),
      })
      .parse(input);
    await db.$transaction(async (tx) => {
      const atual = await tx.ativAcao.findUnique({ where: { id: d.id } });
      if (!atual) throw new Error("Ação não encontrada. Recarregue a página.");
      if (["realizada", "nao_realizada", "cancelada", "reprovada"].includes(atual.situacao)) {
        throw new Error("Ação encerrada não muda de dia. Para repetir, use Duplicar.");
      }
      const livre = ["rascunho", "ajuste", "pendente"].includes(atual.situacao);
      if (!livre && user.role !== "ADMIN") throw new Error("Depois de aprovada, só administradores mudam o dia da ação.");
      const inicio = d.inicio === undefined ? atual.inicio : d.inicio;
      const fim = d.fim === undefined ? atual.fim : d.fim;
      const antes = diaDaData(atual.data);
      if (antes === d.dia && inicio === atual.inicio && fim === atual.fim) return;
      await tx.ativAcao.update({ where: { id: d.id }, data: { data: paraData(d.dia), inicio, fim } });
      const quando = (dia: string, i: string | null, f: string | null) =>
        `${mostrarDia(dia, true)}${i ? `, ${i}${f ? `–${f}` : ""}` : ""}`;
      await historico(tx, d.id, user.name, "Mudou o dia da ação", {
        de: quando(antes, atual.inicio, atual.fim),
        para: quando(d.dia, inicio, fim),
      });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/* -------------------------------------------------------------------------- */
/* Equipe (escala)                                                             */
/* -------------------------------------------------------------------------- */

export async function escalar(input: { acaoId: string; promotoraIds: string[] }): Promise<Resultado<{ total: number }>> {
  try {
    const user = await requireUser();
    const d = z
      .object({ acaoId: z.string().min(1), promotoraIds: z.array(z.string().min(1)).min(1, "Escolha quem vai.").max(60) })
      .parse(input);
    const total = await db.$transaction(async (tx) => {
      const acao = await tx.ativAcao.findUnique({ where: { id: d.acaoId }, include: { escalas: { select: { promotoraId: true } } } });
      if (!acao) throw new Error("Ação não encontrada.");
      if (["cancelada", "reprovada"].includes(acao.situacao)) throw new Error("A ação foi cancelada ou reprovada.");
      const ja = new Set(acao.escalas.map((e) => e.promotoraId));
      const novas = await tx.ativPromotora.findMany({ where: { id: { in: d.promotoraIds.filter((x) => !ja.has(x)) } } });
      for (const p of novas) {
        await tx.ativEscala.create({ data: { acaoId: d.acaoId, promotoraId: p.id, token: await novoToken(), cacheCentavos: p.cacheCentavos } });
      }
      if (novas.length) await historico(tx, d.acaoId, user.name, "Escalou a equipe", { nota: novas.map((p) => p.nome).join(", ") });
      return novas.length;
    });
    refreshAll();
    return { ok: true, total };
  } catch (e) {
    return falha(e);
  }
}

export async function removerDaEscala(escalaId: string): Promise<Resultado> {
  try {
    const user = await requireUser();
    const e = await db.ativEscala.findUnique({ where: { id: escalaId }, include: { promotora: true, fotos: true } });
    if (!e) throw new Error("Essa pessoa já saiu da escala. Recarregue a página.");
    if (e.checkinEm && user.role !== "ADMIN") throw new Error("Ela já fez check-in: só administradores tiram da escala.");
    await db.$transaction(async (tx) => {
      await tx.ativEscala.delete({ where: { id: escalaId } });
      await historico(tx, e.acaoId, user.name, "Tirou da escala", { nota: e.promotora.nome });
    });
    for (const f of e.fotos) if (!f.key.startsWith("exemplo:")) await deleteFile(f.key);
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** Gera um link novo (o antigo para de funcionar). */
export async function trocarLink(escalaId: string): Promise<Resultado> {
  try {
    const user = await requireUser();
    const e = await db.ativEscala.update({ where: { id: escalaId }, data: { token: await novoToken() }, include: { promotora: true } });
    await db.ativHistorico.create({ data: { acaoId: e.acaoId, quem: user.name, oque: "Trocou o link do app", nota: e.promotora.nome } });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** Correção do gestor no turno: cachê e números de campo. */
export async function corrigirEscala(input: {
  id: string;
  cache: string;
  abordagens: number | string | null;
  amostras: number | string | null;
  vendas: number | string | null;
  leads: number | string | null;
  aceitacao: number | string | null;
  observacao: string;
}): Promise<Resultado> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        id: z.string().min(1),
        cache: dinheiro("Cachê"),
        abordagens: inteiroOuNulo,
        amostras: inteiroOuNulo,
        vendas: inteiroOuNulo,
        leads: inteiroOuNulo,
        aceitacao: inteiroOuNulo.refine((v) => v === null || (v >= 1 && v <= 5), "Aceitação vai de 1 a 5."),
        observacao: texto(2000),
      })
      .parse(input);
    await db.$transaction(async (tx) => {
      const e = await tx.ativEscala.update({
        where: { id: d.id },
        data: {
          cacheCentavos: d.cache,
          abordagens: d.abordagens ?? 0,
          amostras: d.amostras ?? 0,
          vendas: d.vendas ?? 0,
          leads: d.leads ?? 0,
          aceitacao: d.aceitacao,
          observacao: d.observacao,
        },
        include: { promotora: true },
      });
      await historico(tx, e.acaoId, user.name, "Corrigiu os números da equipe", { nota: e.promotora.nome });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function tratarOcorrencia(input: { id: string; resposta: string }): Promise<Resultado> {
  try {
    const user = await requireUser();
    const d = z.object({ id: z.string().min(1), resposta: texto(1000) }).parse(input);
    await db.$transaction(async (tx) => {
      const o = await tx.ativOcorrencia.update({
        where: { id: d.id },
        data: { tratadaEm: new Date(), tratadaPor: user.name, resposta: d.resposta },
        include: { escala: true },
      });
      await historico(tx, o.escala.acaoId, user.name, "Tratou uma ocorrência", { nota: `${o.tipo}${d.resposta ? ` · ${d.resposta}` : ""}` });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** Apaga uma ocorrência registrada por engano (fica a nota no histórico da ação). */
export async function excluirOcorrencia(id: string): Promise<Resultado> {
  try {
    const user = await requireUser();
    await db.$transaction(async (tx) => {
      const o = await tx.ativOcorrencia.delete({ where: { id }, include: { escala: { include: { promotora: true } } } });
      await historico(tx, o.escala.acaoId, user.name, "Apagou uma ocorrência", {
        nota: `${o.tipo} · registrada por ${o.escala.promotora.nome}`,
      });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/* -------------------------------------------------------------------------- */
/* Custos e retorno                                                            */
/* -------------------------------------------------------------------------- */

export async function lancar(input: {
  /** Com id, corrige um lançamento que já existe. */
  id?: string;
  acaoId: string;
  tipo: "custo" | "retorno";
  categoria: string;
  valor: string;
  dia: string;
  documento: string;
  descricao: string;
}): Promise<Resultado> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        id: z.string().min(1).optional(),
        acaoId: z.string().min(1),
        tipo: z.enum(["custo", "retorno"]),
        categoria: texto(60).min(1, "Escolha a categoria."),
        valor: dinheiro("Valor"),
        dia: z.string().refine(diaValido, "Informe a data do lançamento."),
        documento: texto(80),
        descricao: texto(300),
      })
      .parse(input);
    if (!d.valor) throw new Error("Informe o valor.");
    if (!(CATEGORIAS[d.tipo] as readonly string[]).includes(d.categoria)) throw new Error("Categoria inválida.");
    const campos = {
      tipo: d.tipo,
      categoria: d.categoria,
      valorCentavos: d.valor!,
      data: paraData(d.dia),
      documento: d.documento,
      descricao: d.descricao,
    };
    await db.$transaction(async (tx) => {
      if (d.id) {
        const antes = await tx.ativLancamento.findUnique({ where: { id: d.id } });
        if (!antes || antes.acaoId !== d.acaoId) throw new Error("Lançamento não encontrado. Recarregue a página.");
        await tx.ativLancamento.update({ where: { id: d.id }, data: campos });
        await historico(tx, d.acaoId, user.name, d.tipo === "custo" ? "Corrigiu um custo" : "Corrigiu um retorno", {
          de: `${antes.categoria} · ${reais(antes.valorCentavos)}`,
          para: `${d.categoria} · ${reais(d.valor)}`,
        });
        return;
      }
      await tx.ativLancamento.create({ data: { ...campos, acaoId: d.acaoId, criadoPor: user.name } });
      await historico(tx, d.acaoId, user.name, d.tipo === "custo" ? "Lançou um custo" : "Lançou um retorno", {
        nota: `${d.categoria}${d.descricao ? ` · ${d.descricao}` : ""} · ${reais(d.valor)}`,
      });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function excluirLancamento(id: string): Promise<Resultado> {
  try {
    const user = await requireUser();
    await db.$transaction(async (tx) => {
      const l = await tx.ativLancamento.delete({ where: { id } });
      await historico(tx, l.acaoId, user.name, l.tipo === "custo" ? "Removeu um custo" : "Removeu um retorno", {
        nota: `${l.categoria} · ${reais(l.valorCentavos)}`,
      });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/* -------------------------------------------------------------------------- */
/* Cachês da equipe                                                            */
/* -------------------------------------------------------------------------- */

/** Marca (ou desmarca) como pagos os cachês de uma ou mais escalas. Só administrador. */
export async function marcarCachePago(input: { escalaIds: string[]; pago: boolean }): Promise<Resultado<{ total: number }>> {
  try {
    const user = await requireUser();
    exigirAdmin(user, "marcar cachês como pagos");
    const d = z.object({ escalaIds: z.array(z.string().min(1)).min(1, "Escolha ao menos um cachê.").max(500), pago: z.boolean() }).parse(input);
    const total = await db.$transaction(async (tx) => {
      const escalas = await tx.ativEscala.findMany({
        where: { id: { in: d.escalaIds }, checkinEm: { not: null }, cachePagoEm: d.pago ? null : { not: null } },
        include: { promotora: { select: { nome: true } } },
      });
      if (!escalas.length) return 0;
      await tx.ativEscala.updateMany({
        where: { id: { in: escalas.map((e) => e.id) } },
        data: d.pago ? { cachePagoEm: new Date(), cachePagoPor: user.name } : { cachePagoEm: null, cachePagoPor: null },
      });
      const porAcao = new Map<string, string[]>();
      for (const e of escalas) porAcao.set(e.acaoId, [...(porAcao.get(e.acaoId) ?? []), `${e.promotora.nome}${e.cacheCentavos ? ` (${reais(e.cacheCentavos)})` : ""}`]);
      for (const [acaoId, nomes] of porAcao) {
        await historico(tx, acaoId, user.name, d.pago ? "Marcou cachê como pago" : "Desmarcou cachê pago", { nota: nomes.join(", ") });
      }
      return escalas.length;
    });
    refreshAll();
    return { ok: true, total };
  } catch (e) {
    return falha(e);
  }
}

/* -------------------------------------------------------------------------- */
/* Cadastros                                                                   */
/* -------------------------------------------------------------------------- */

const diaOuNulo = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || diaValido(v), "Data inválida.");

export async function salvarEvento(input: {
  id?: string;
  nome: string;
  cidade: string;
  uf: string;
  inicio?: string;
  fim?: string;
  orcamento?: string;
  projectId?: string | null;
}): Promise<Resultado<{ id: string }>> {
  try {
    await requireUser();
    const d = z
      .object({
        id: z.string().min(1).optional(),
        nome: texto(120).min(2, "Dê um nome ao evento."),
        cidade: texto(80),
        uf: texto(2).transform((v) => v.toUpperCase()),
        inicio: diaOuNulo,
        fim: diaOuNulo,
        orcamento: dinheiro("Orçamento"),
        projectId: z.string({ error: "Escolha o projeto do gestor a que este evento pertence." }).trim().min(1, "Escolha o projeto do gestor a que este evento pertence."),
      })
      .parse(input);
    if (!(await db.project.findUnique({ where: { id: d.projectId }, select: { id: true } }))) throw new Error("Projeto não encontrado. Recarregue a página.");
    if (d.inicio && d.fim && d.fim < d.inicio) throw new Error("O fim do evento não pode ser antes do início.");
    const dados = {
      nome: d.nome,
      cidade: d.cidade,
      uf: d.uf,
      inicio: d.inicio ? paraData(d.inicio) : null,
      fim: d.fim ? paraData(d.fim) : null,
      orcamentoCentavos: d.orcamento,
      projectId: d.projectId,
    };
    const salvo = d.id ? await db.ativEvento.update({ where: { id: d.id }, data: dados }) : await db.ativEvento.create({ data: dados });
    refreshAll();
    return { ok: true, id: salvo.id };
  } catch (e) {
    return falha(e);
  }
}

export async function salvarMarca(input: { id?: string; nome: string; contato: string; ativa: boolean }): Promise<Resultado<{ id: string }>> {
  try {
    await requireUser();
    const d = z
      .object({ id: z.string().min(1).optional(), nome: texto(100).min(2, "Dê o nome da marca."), contato: texto(200), ativa: z.boolean() })
      .parse(input);
    const salvo = d.id
      ? await db.ativMarca.update({ where: { id: d.id }, data: { nome: d.nome, contato: d.contato, ativa: d.ativa } })
      : await db.ativMarca.create({ data: { nome: d.nome, contato: d.contato, ativa: d.ativa } });
    refreshAll();
    return { ok: true, id: salvo.id };
  } catch (e) {
    return falha(e);
  }
}

const pagamentoSchema = z
  .object({
    pixTipo: z.enum(["", ...TIPOS_PIX], { message: "Tipo de chave Pix inválido." }),
    pixChave: texto(140),
    titular: texto(100),
    documento: texto(20),
    banco: texto(80),
    agencia: texto(20),
    conta: texto(30),
  })
  .transform((p) => ({ ...p, pixTipo: p.pixChave ? p.pixTipo : ("" as const) }))
  .superRefine((p, ctx) => {
    if (p.pixChave && !p.pixTipo) ctx.addIssue({ code: "custom", message: "Escolha o tipo da chave Pix." });
    const erroPix = p.pixChave && p.pixTipo ? erroNaChavePix(p.pixTipo, p.pixChave) : null;
    if (erroPix) ctx.addIssue({ code: "custom", message: erroPix });
    if (p.documento && !cpfValido(p.documento) && !cnpjValido(p.documento)) ctx.addIssue({ code: "custom", message: "CPF ou CNPJ inválido. Confira os números." });
  });

export type PagamentoEntrada = z.input<typeof pagamentoSchema>;

export async function salvarPromotora(input: {
  id?: string;
  nome: string;
  whatsapp: string;
  cidade: string;
  cache: string;
  observacao: string;
  ativa: boolean;
  /** Só administrador manda (e vê). Sem isto, os dados de pagamento ficam como estão. */
  pagamento?: PagamentoEntrada;
}): Promise<Resultado<{ id: string }>> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        id: z.string().min(1).optional(),
        nome: texto(100).min(2, "Informe o nome."),
        whatsapp: texto(40),
        cidade: texto(80),
        cache: dinheiro("Cachê"),
        observacao: texto(500),
        ativa: z.boolean(),
        pagamento: pagamentoSchema.optional(),
      })
      .parse(input);
    if (d.pagamento) exigirAdmin(user, "mudar os dados de pagamento");
    const dados: Prisma.AtivPromotoraUncheckedCreateInput = { nome: d.nome, whatsapp: d.whatsapp, cidade: d.cidade, cacheCentavos: d.cache, observacao: d.observacao, ativa: d.ativa };
    if (d.pagamento) {
      const antes = d.id
        ? await db.ativPromotora.findUnique({
            where: { id: d.id },
            select: { pixTipo: true, pixChave: true, titular: true, documento: true, banco: true, agencia: true, conta: true },
          })
        : null;
      const mudou = antes
        ? (Object.keys(d.pagamento) as (keyof typeof d.pagamento)[]).some((k) => antes[k] !== d.pagamento![k])
        : Object.values(d.pagamento).some(Boolean);
      Object.assign(dados, d.pagamento);
      if (mudou) Object.assign(dados, { pagamentoEm: new Date(), pagamentoPor: user.name });
    }
    const salvo = d.id ? await db.ativPromotora.update({ where: { id: d.id }, data: dados }) : await db.ativPromotora.create({ data: dados });
    refreshAll();
    return { ok: true, id: salvo.id };
  } catch (e) {
    return falha(e);
  }
}

/** Exclui o cadastro. Com histórico (ações ou escalas), só desativando. */
export async function excluirCadastro(input: { tipo: "evento" | "marca" | "promotora"; id: string }): Promise<Resultado> {
  try {
    const user = await requireUser();
    exigirAdmin(user, "excluir cadastros");
    const d = z.object({ tipo: z.enum(["evento", "marca", "promotora"]), id: z.string().min(1) }).parse(input);
    if (d.tipo === "promotora") {
      const n = await db.ativEscala.count({ where: { promotoraId: d.id } });
      if (n) throw new Error(`Ela está em ${n} escala(s). Desative o cadastro em vez de excluir, para não perder o histórico.`);
      await db.ativPromotora.delete({ where: { id: d.id } });
    } else if (d.tipo === "marca") {
      await db.ativMarca.delete({ where: { id: d.id } });
    } else {
      await db.ativEvento.delete({ where: { id: d.id } });
    }
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/* -------------------------------------------------------------------------- */
/* Dados de exemplo                                                            */
/* -------------------------------------------------------------------------- */

export async function criarExemplo(): Promise<Resultado<{ acoes: number }>> {
  try {
    const user = await requireUser();
    exigirAdmin(user, "gerar dados de exemplo");
    const ja = await db.ativAcao.count({ where: { exemplo: true } });
    if (ja) throw new Error("Os dados de exemplo já existem. Apague antes de gerar de novo.");
    const acoes = await gerarDadosDeExemplo(user.name, novoToken);
    refreshAll();
    return { ok: true, acoes };
  } catch (e) {
    return falha(e);
  }
}

export async function apagarExemplo(): Promise<Resultado> {
  try {
    const user = await requireUser();
    exigirAdmin(user, "apagar os dados de exemplo");
    // Fotos de verdade mandadas para uma ação de exemplo (num teste do app) também saem do armazenamento.
    const fotos = await db.ativFoto.findMany({ where: { escala: { acao: { exemplo: true } } }, select: { key: true } });
    await db.$transaction([
      db.ativAcao.deleteMany({ where: { exemplo: true } }),
      db.ativPromotora.deleteMany({ where: { exemplo: true, escalas: { none: {} } } }),
      db.ativMarca.deleteMany({ where: { exemplo: true } }),
      db.ativEvento.deleteMany({ where: { exemplo: true } }),
    ]);
    for (const f of fotos) if (!f.key.startsWith("exemplo:")) await deleteFile(f.key);
    refreshAll();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}
