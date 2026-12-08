import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertProjectAccess } from "@/lib/permissions";
import { getProjectTasks, getProjectTags, getViewPref } from "@/lib/queries";
import { serializeTasks } from "@/lib/serialize";
import { lugarNoCalendario } from "@/lib/asana/espelhoRegras";
import type { EspelhoNoCalendario } from "@/lib/asana/espelhoVisual";
import { CalendarView } from "@/components/views/CalendarView";

/** A trava da leitura vale 6 min (lib/asana/espelho): mais velha que isso, a leitura morreu. */
const lendoAgora = (desde: Date | null | undefined) => !!desde && Date.now() - desde.getTime() < 6 * 60_000;

export default async function CalendarPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const user = await requireUser();
  const { projectId } = await params;
  await assertProjectAccess(user, projectId, false);

  const pref = await getViewPref(user, projectId, "calendar");
  const [{ tasks }, tags, vinculos, pecas, sinc] = await Promise.all([
    getProjectTasks(projectId, pref.filters),
    getProjectTags(projectId),
    db.asanaProjeto.count({ where: { projectId } }),
    db.asanaPeca.findMany({
      where: { projectId },
      select: {
        id: true,
        nome: true,
        tipo: true,
        prazoDia: true,
        prazoHora: true,
        concluida: true,
        concluidaEm: true,
        etapasFeitas: true,
        etapasTotal: true,
        responsavel: true,
        _count: { select: { anexos: true } },
      },
    }),
    db.asanaSincronia.findUnique({ where: { projectId } }),
  ]);

  const resumo = (sinc?.resumo ?? {}) as { faltamLer?: number; faltamCopiar?: number };
  const asana: EspelhoNoCalendario | null =
    vinculos > 0
      ? {
          pecas: pecas.map((p) => {
            const lugar = lugarNoCalendario(p);
            return {
              id: p.id,
              nome: p.nome,
              tipo: p.tipo,
              dia: lugar.dia,
              hora: lugar.hora,
              peloFim: lugar.peloFim,
              concluida: p.concluida,
              etapasFeitas: p.etapasFeitas,
              etapasTotal: p.etapasTotal,
              anexos: p._count.anexos,
              responsavel: p.responsavel,
            };
          }),
          status: {
            lidaEm: sinc?.lidaEm?.toISOString() ?? null,
            rodando: lendoAgora(sinc?.rodandoDesde),
            erro: sinc?.erro ?? null,
            faltamLer: resumo.faltamLer ?? 0,
            faltamCopiar: resumo.faltamCopiar ?? 0,
          },
        }
      : null;

  return (
    <CalendarView
      projectId={projectId}
      tasks={serializeTasks(tasks)}
      tags={tags.map((t) => ({ id: t.id, name: t.name, color: t.color }))}
      filters={pref.filters}
      sortBy={pref.sortBy}
      groupBy={pref.groupBy}
      asana={asana}
    />
  );
}
