"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertProjectAccess, ForbiddenError } from "@/lib/permissions";
import { deleteFile } from "@/lib/storage";
import type { SessionUser } from "@/lib/auth";
import { initialOrders } from "@/lib/ordering";
import { PROJECT_STATUSES, PROJECT_ROLES, PALETTE } from "@/lib/enums";
import { refreshAll } from "@/lib/revalidate";
import { apagarEspelhoDoProjeto } from "@/lib/asana/espelho";

const createSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome ao projeto.").max(120),
  color: z.string().default(PALETTE[0]),
  icon: z.string().default("layout-list"),
  description: z.string().optional().nullable(),
});

export async function createProject(input: z.infer<typeof createSchema>) {
  const user = await requireUser();
  const data = createSchema.parse(input);

  const orders = initialOrders(3);
  const project = await db.project.create({
    data: {
      name: data.name,
      color: data.color,
      icon: data.icon,
      description: data.description ?? null,
      members: { create: { userId: user.id, role: "OWNER", favorite: true } },
      sections: {
        create: [
          { name: "A fazer", order: orders[0] },
          { name: "Em andamento", order: orders[1] },
          { name: "Concluído", order: orders[2] },
        ],
      },
    },
  });

  refreshAll();
  return { id: project.id };
}

export async function createProjectAndOpen(formData: FormData) {
  const { id } = await createProject({
    name: String(formData.get("name") ?? ""),
    color: String(formData.get("color") ?? PALETTE[0]),
    icon: "layout-list",
    description: null,
  });
  redirect(`/projects/${id}/list`);
}

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().nullable().optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
});

export async function updateProject(projectId: string, patch: z.infer<typeof updateSchema>) {
  const user = await requireUser();
  await assertProjectAccess(user, projectId, true);
  const data = updateSchema.parse(patch);

  await db.project.update({
    where: { id: projectId },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
      ...(data.icon !== undefined ? { icon: data.icon } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.startDate !== undefined
        ? { startDate: data.startDate ? new Date(data.startDate) : null }
        : {}),
      ...(data.endDate !== undefined
        ? { endDate: data.endDate ? new Date(data.endDate) : null }
        : {}),
    },
  });

  refreshAll();
  return { ok: true };
}

export async function toggleFavorite(projectId: string) {
  const user = await requireUser();
  await assertProjectAccess(user, projectId, false);

  const membership = await db.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
  });

  if (!membership) {
    await db.projectMember.create({
      data: { projectId, userId: user.id, role: "EDITOR", favorite: true },
    });
  } else {
    await db.projectMember.update({
      where: { projectId_userId: { projectId, userId: user.id } },
      data: { favorite: !membership.favorite },
    });
  }

  refreshAll();
  return { ok: true };
}

export async function archiveProject(projectId: string, archived: boolean) {
  const user = await requireUser();
  await assertProjectAccess(user, projectId, true);
  await db.project.update({ where: { id: projectId }, data: { archived } });
  refreshAll();
  return { ok: true };
}

/* ------------------------------------------------------ excluir projeto */

/** Apagar o projeto inteiro é só de ADMIN ou de quem é OWNER dele. */
async function assertPodeExcluir(user: SessionUser, projectId: string) {
  if (user.role === "ADMIN") return;
  const membership = await db.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
    select: { role: true },
  });
  if (membership?.role !== "OWNER") {
    throw new ForbiddenError("Só o dono do projeto (Owner) ou um administrador pode excluí-lo.");
  }
}

/**
 * Tarefas que só existem neste projeto (com as subtarefas, em qualquer
 * profundidade). Tarefa que também mora em outro projeto não sai: perde só
 * o vínculo com este.
 */
async function tarefasDoProjeto(projectId: string) {
  const links = await db.taskProject.findMany({
    where: { projectId },
    select: { taskId: true, task: { select: { _count: { select: { projects: true } } } } },
  });
  const exclusivas = links.filter((l) => l.task._count.projects === 1).map((l) => l.taskId);
  const todas = [...exclusivas];
  for (let nivel = exclusivas; nivel.length; ) {
    const filhas = await db.task.findMany({ where: { parentTaskId: { in: nivel } }, select: { id: true } });
    nivel = filhas.map((f) => f.id);
    todas.push(...nivel);
  }
  return { exclusivas, todas, compartilhadas: links.length - exclusivas.length };
}

/** O que a exclusão vai levar, para a confirmação mostrar antes. */
export async function resumoExclusaoProjeto(projectId: string) {
  const user = await requireUser();
  try {
    await assertPodeExcluir(user, projectId);
  } catch (e) {
    return { ok: false as const, erro: e instanceof Error ? e.message : "Sem permissão." };
  }
  const { exclusivas, todas, compartilhadas } = await tarefasDoProjeto(projectId);
  const [relatorios, anexos, instagram] = await Promise.all([
    db.relatorioMensal.count({ where: { projectId } }),
    db.attachment.count({ where: { taskId: { in: todas } } }),
    db.instagramAccount.findUnique({ where: { projectId }, select: { username: true, igUserId: true } }),
  ]);
  return {
    ok: true as const,
    tarefas: exclusivas.length,
    subtarefas: todas.length - exclusivas.length,
    compartilhadas,
    relatorios,
    anexos,
    instagram: instagram?.igUserId ? instagram.username : null,
  };
}

/**
 * Exclui o projeto e tudo que é só dele: tarefas exclusivas (com subtarefas,
 * comentários, anexos e histórico), seções, relatórios, conexão do Instagram,
 * Direct e stories coletados. Pede o nome do projeto digitado como
 * confirmação. Os arquivos dos anexos saem do armazenamento depois do banco.
 */
export async function deleteProject(projectId: string, confirmacao: string) {
  const user = await requireUser();
  try {
    await assertPodeExcluir(user, projectId);
  } catch (e) {
    return { ok: false as const, erro: e instanceof Error ? e.message : "Sem permissão." };
  }

  const project = await db.project.findUnique({ where: { id: projectId }, select: { name: true } });
  if (!project) return { ok: false as const, erro: "Projeto não encontrado." };
  if (confirmacao.trim() !== project.name.trim()) {
    return { ok: false as const, erro: "O nome digitado não confere com o do projeto." };
  }

  const { todas } = await tarefasDoProjeto(projectId);
  // As cópias do espelho do Asana saem antes: o cascade apagaria as linhas e deixaria os arquivos.
  await apagarEspelhoDoProjeto(projectId);
  const anexos = await db.attachment.findMany({
    where: { taskId: { in: todas } },
    select: { storageKey: true },
  });

  await db.$transaction([
    db.notification.deleteMany({ where: { taskId: { in: todas } } }),
    db.task.deleteMany({ where: { id: { in: todas } } }),
    db.project.delete({ where: { id: projectId } }),
  ]);
  // Um arquivo que falhe ao apagar não desfaz a exclusão: fica só ocupando espaço.
  await Promise.allSettled(anexos.map((a) => deleteFile(a.storageKey)));

  refreshAll();
  return { ok: true as const };
}

export async function addMember(projectId: string, email: string, role: string) {
  const user = await requireUser();
  await assertProjectAccess(user, projectId, true);

  const target = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!target) throw new Error("Nenhum usuário com esse e-mail.");

  const parsedRole = z.enum(PROJECT_ROLES).parse(role);
  await db.projectMember.upsert({
    where: { projectId_userId: { projectId, userId: target.id } },
    create: { projectId, userId: target.id, role: parsedRole },
    update: { role: parsedRole },
  });

  refreshAll();
  return { ok: true };
}

export async function removeMember(projectId: string, userId: string) {
  const user = await requireUser();
  await assertProjectAccess(user, projectId, true);
  await db.projectMember.delete({ where: { projectId_userId: { projectId, userId } } });
  refreshAll();
  return { ok: true };
}
