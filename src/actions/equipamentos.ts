"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deleteFile } from "@/lib/storage";
import { refreshAll } from "@/lib/revalidate";
import { conferirDatas, diaDe, etiqueta, paraData } from "@/lib/equipamentos";

/* ============================================================================
   Ações da aba Equipamentos. Todo usuário logado cadastra, empresta e
   devolve; excluir um equipamento (e o histórico dele) só administrador.
   A foto vai por /api/equipamentos/[id]/foto, porque passa do limite de
   1 MB das Server Actions.
   ========================================================================== */

type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const erro = (e: unknown) => ({
  ok: false as const,
  erro: e instanceof z.ZodError ? (e.issues[0]?.message ?? "Dados inválidos.") : e instanceof Error ? e.message : String(e),
});

const texto = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);
const dia = z.string().trim();
const diaOuNulo = z
  .string()
  .trim()
  .nullable()
  .transform((v) => (v ? v : null));

/* -------------------------------------------------------------------------- */
/* equipamentos                                                                */
/* -------------------------------------------------------------------------- */

/** Cria (sem id) ou edita o nome e a especificação. */
export async function salvarEquipamento(input: {
  id?: string;
  nome: string;
  especificacao: string;
}): Promise<Resultado<{ id: string }>> {
  try {
    await requireUser();
    const d = z
      .object({
        id: z.string().min(1).optional(),
        nome: texto(80).min(1, "Dê um nome ao equipamento."),
        especificacao: texto(400),
      })
      .parse(input);
    const salvo = d.id
      ? await db.equipamento.update({ where: { id: d.id }, data: { nome: d.nome, especificacao: d.especificacao } })
      : await db.equipamento.create({ data: { nome: d.nome, especificacao: d.especificacao } });
    refreshAll();
    return { ok: true, id: salvo.id };
  } catch (e) {
    return erro(e);
  }
}

/** Apaga o equipamento, a foto e o histórico de empréstimos dele. */
export async function excluirEquipamento(id: string): Promise<Resultado> {
  try {
    const user = await requireUser();
    if (user.role !== "ADMIN") throw new Error("Só administradores excluem equipamentos.");
    const eq = await db.equipamento.findUnique({ where: { id } });
    if (!eq) throw new Error("Equipamento não encontrado.");
    await db.equipamento.delete({ where: { id } });
    if (eq.fotoKey) await deleteFile(eq.fotoKey);
    refreshAll();
    return { ok: true };
  } catch (e) {
    return erro(e);
  }
}

/* -------------------------------------------------------------------------- */
/* empréstimos                                                                 */
/* -------------------------------------------------------------------------- */

/** Registra que a pessoa pegou um ou mais equipamentos (um registro por item). */
export async function emprestar(input: {
  equipamentoIds: string[];
  pessoa: string;
  retirada: string;
  prevista: string | null;
  observacao: string;
}): Promise<Resultado<{ total: number }>> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        equipamentoIds: z.array(z.string().min(1)).min(1, "Escolha pelo menos um equipamento.").max(100),
        pessoa: texto(80).min(1, "Informe o responsável (quem pegou)."),
        retirada: dia,
        prevista: diaOuNulo,
        observacao: texto(500),
      })
      .parse(input);
    const problema = conferirDatas({ retirada: d.retirada, prevista: d.prevista, devolvido: null });
    if (problema) throw new Error(problema);

    const ids = [...new Set(d.equipamentoIds)];
    await db.$transaction(async (tx) => {
      const ocupados = await tx.emprestimo.findMany({
        where: { equipamentoId: { in: ids }, devolvidoEm: null },
        include: { equipamento: { select: { numero: true, nome: true } } },
      });
      if (ocupados.length) {
        const o = ocupados[0];
        throw new Error(
          `${etiqueta(o.equipamento.numero)} ${o.equipamento.nome} já está com ${o.pessoa}. Registre a devolução antes.`,
        );
      }
      const existem = await tx.equipamento.count({ where: { id: { in: ids } } });
      if (existem !== ids.length) throw new Error("Algum equipamento escolhido não existe mais. Recarregue a página.");
      await tx.emprestimo.createMany({
        data: ids.map((equipamentoId) => ({
          equipamentoId,
          pessoa: d.pessoa,
          retiradaEm: paraData(d.retirada),
          previstaEm: d.prevista ? paraData(d.prevista) : null,
          observacao: d.observacao,
          registradoPor: user.name,
        })),
      });
    });
    refreshAll();
    return { ok: true, total: ids.length };
  } catch (e) {
    return erro(e);
  }
}

/** Registra a devolução de um ou mais empréstimos em aberto. */
export async function devolver(input: {
  emprestimoIds: string[];
  devolvido: string;
  obsDevolucao: string;
}): Promise<Resultado<{ total: number }>> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        emprestimoIds: z.array(z.string().min(1)).min(1, "Escolha o que voltou.").max(100),
        devolvido: dia,
        obsDevolucao: texto(500),
      })
      .parse(input);
    const abertos = await db.emprestimo.findMany({ where: { id: { in: d.emprestimoIds }, devolvidoEm: null } });
    if (!abertos.length) throw new Error("Esses empréstimos já estavam devolvidos. Recarregue a página.");
    for (const e of abertos) {
      const problema = conferirDatas({
        retirada: diaDe(e.retiradaEm),
        prevista: null,
        devolvido: d.devolvido,
      });
      if (problema) throw new Error(problema);
    }
    await db.emprestimo.updateMany({
      where: { id: { in: abertos.map((e) => e.id) }, devolvidoEm: null },
      data: { devolvidoEm: paraData(d.devolvido), obsDevolucao: d.obsDevolucao, devolucaoPor: user.name },
    });
    refreshAll();
    return { ok: true, total: abertos.length };
  } catch (e) {
    return erro(e);
  }
}

/** Corrige um registro (quem, datas, observações). Devolvido vazio reabre. */
export async function editarEmprestimo(input: {
  id: string;
  pessoa: string;
  retirada: string;
  prevista: string | null;
  devolvido: string | null;
  observacao: string;
  obsDevolucao: string;
}): Promise<Resultado> {
  try {
    const user = await requireUser();
    const d = z
      .object({
        id: z.string().min(1),
        pessoa: texto(80).min(1, "Informe o responsável (quem pegou)."),
        retirada: dia,
        prevista: diaOuNulo,
        devolvido: diaOuNulo,
        observacao: texto(500),
        obsDevolucao: texto(500),
      })
      .parse(input);
    const problema = conferirDatas(d);
    if (problema) throw new Error(problema);

    await db.$transaction(async (tx) => {
      const atual = await tx.emprestimo.findUnique({ where: { id: d.id } });
      if (!atual) throw new Error("Registro não encontrado.");
      if (!d.devolvido) {
        const outro = await tx.emprestimo.findFirst({
          where: { equipamentoId: atual.equipamentoId, devolvidoEm: null, id: { not: d.id } },
        });
        if (outro) throw new Error(`Não dá para reabrir: o equipamento já está com ${outro.pessoa}.`);
      }
      await tx.emprestimo.update({
        where: { id: d.id },
        data: {
          pessoa: d.pessoa,
          retiradaEm: paraData(d.retirada),
          previstaEm: d.prevista ? paraData(d.prevista) : null,
          devolvidoEm: d.devolvido ? paraData(d.devolvido) : null,
          observacao: d.observacao,
          obsDevolucao: d.devolvido ? d.obsDevolucao : "",
          devolucaoPor: d.devolvido ? (atual.devolucaoPor ?? user.name) : null,
        },
      });
    });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return erro(e);
  }
}

/** Apaga um registro lançado por engano. */
export async function excluirEmprestimo(id: string): Promise<Resultado> {
  try {
    await requireUser();
    await db.emprestimo.delete({ where: { id } });
    refreshAll();
    return { ok: true };
  } catch (e) {
    return erro(e);
  }
}
