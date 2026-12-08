import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertProjectAccess } from "@/lib/permissions";
import { acoesDoProjeto } from "@/lib/ativacao/dados";
import { diaDe } from "@/lib/ativacao/regras";
import { resumoDoProjeto } from "@/lib/ativacao/visoes";
import { ProjetoAtivacao } from "@/components/ativacao/ProjetoAtivacao";

/* Aba "Ativação" do projeto: os eventos dele e as ações de campo de cada um. */

export const dynamic = "force-dynamic";

export default async function AtivacaoDoProjetoPage({ params }: { params: Promise<{ projectId: string }> }) {
  const user = await requireUser();
  const { projectId } = await params;
  await assertProjectAccess(user, projectId, false);
  const [eventos, acoes] = await Promise.all([
    db.ativEvento.findMany({ where: { projectId }, include: { _count: { select: { acoes: true } } }, orderBy: [{ inicio: "desc" }, { nome: "asc" }] }),
    acoesDoProjeto(projectId),
  ]);
  return (
    <ProjetoAtivacao
      projectId={projectId}
      eventos={eventos.map((e) => ({
        id: e.id,
        nome: e.nome,
        cidade: e.cidade,
        uf: e.uf,
        inicio: e.inicio ? diaDe(e.inicio) : null,
        fim: e.fim ? diaDe(e.fim) : null,
        orcamento: e.orcamentoCentavos,
        acoes: e._count.acoes,
      }))}
      acoes={acoes}
      resumo={resumoDoProjeto(acoes)}
    />
  );
}
