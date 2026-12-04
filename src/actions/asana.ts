"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertProjectAccess } from "@/lib/permissions";
import { cifrar } from "@/lib/meta";
import { contaDoToken, projetosDoWorkspace, tokenAsana, lerConfigAsana, type ProjetoAsana } from "@/lib/asana/api";

/* ============================================================================
   Ações da aba Asana. Conectar e desconectar o token: só administrador (vale
   para o gestor inteiro). Escolher os projetos do Asana de um projeto: quem
   pode editar o projeto.
   ========================================================================== */

type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const falhou = (e: unknown) => ({
  ok: false as const,
  erro: e instanceof z.ZodError ? e.issues[0]?.message ?? "Dados inválidos." : e instanceof Error ? e.message : String(e),
});

async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") throw new Error("Só administradores conectam o Asana.");
  return user;
}

/** Confere o token no Asana, escolhe o workspace da empresa e guarda cifrado. */
export async function conectarAsana(token: string): Promise<Resultado<{ conta: string; workspace: string }>> {
  try {
    const user = await requireAdmin();
    const t = z
      .string()
      .trim()
      .min(20, "Cole o token inteiro.")
      .max(300, "Isso não parece um token do Asana.")
      .regex(/^[\w/:.-]+$/, "Cole só o token, sem espaços nem aspas.")
      .parse(token);
    const conta = await contaDoToken(t);
    const ws = conta.workspaces.find((w) => w.organizacao) ?? conta.workspaces[0];
    if (!ws) throw new Error("Este token não enxerga nenhum workspace no Asana.");
    const dados = { token: cifrar(t), workspaceGid: ws.gid, workspaceNome: ws.nome, conta: conta.nome, conectadoPor: user.name };
    await db.asanaConfig.upsert({ where: { id: "asana" }, create: { id: "asana", ...dados }, update: dados });
    revalidatePath("/projects", "layout");
    return { ok: true, conta: conta.nome, workspace: ws.nome };
  } catch (e) {
    return falhou(e);
  }
}

export async function desconectarAsana(): Promise<Resultado> {
  try {
    await requireAdmin();
    await db.asanaConfig.updateMany({ where: { id: "asana" }, data: { token: null } });
    revalidatePath("/projects", "layout");
    return { ok: true };
  } catch (e) {
    return falhou(e);
  }
}

/** Projetos ativos do workspace conectado, para escolher. */
export async function listarProjetosAsana(): Promise<Resultado<{ projetos: ProjetoAsana[] }>> {
  try {
    await requireUser();
    const token = await tokenAsana();
    if (!token) throw new Error("O Asana ainda não foi conectado.");
    let ws = (await lerConfigAsana())?.workspaceGid ?? null;
    if (!ws) {
      // Token só no ambiente (desenvolvimento): descobre o workspace na hora.
      const conta = await contaDoToken(token);
      ws = (conta.workspaces.find((w) => w.organizacao) ?? conta.workspaces[0])?.gid ?? null;
    }
    if (!ws) throw new Error("O token não enxerga nenhum workspace no Asana.");
    return { ok: true, projetos: await projetosDoWorkspace(token, ws) };
  } catch (e) {
    return falhou(e);
  }
}

const escolha = z
  .array(z.object({ gid: z.string().regex(/^\d{1,30}$/, "Projeto inválido."), nome: z.string().trim().min(1).max(300) }))
  .max(20, "No máximo 20 projetos do Asana por projeto.");

export async function salvarProjetosAsana(
  projectId: string,
  projetos: { gid: string; nome: string }[],
): Promise<Resultado> {
  try {
    const user = await requireUser();
    await assertProjectAccess(user, projectId, true);
    const lista = escolha.parse(projetos);
    await db.$transaction([
      db.asanaProjeto.deleteMany({ where: { projectId } }),
      db.asanaProjeto.createMany({ data: lista.map((p) => ({ projectId, gid: p.gid, nome: p.nome })), skipDuplicates: true }),
    ]);
    revalidatePath(`/projects/${projectId}/asana`);
    return { ok: true };
  } catch (e) {
    return falhou(e);
  }
}
