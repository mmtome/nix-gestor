import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { acoesEntre, lerPagamentos } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv, somarDias } from "@/lib/ativacao/regras";
import { monitorPromotoras } from "@/lib/ativacao/visoes";
import { PerfilPromotora } from "@/components/ativacao/PerfilPromotora";

/* Perfil de uma pessoa da equipe de campo. */

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PerfilPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const q = await searchParams;
  const p = await db.ativPromotora.findUnique({ where: { id } });
  if (!p) notFound();
  const hoje = hojeBR();
  const periodo = lerPeriodoAtiv(q.de, q.ate, hoje, "30d");
  const minha = { escalas: { some: { promotoraId: id } } };
  const admin = user.role === "ADMIN";
  const [doPeriodo, deHoje, proximas, pagamentos] = await Promise.all([
    acoesEntre(periodo.de, periodo.ate, minha),
    acoesEntre(hoje, hoje, minha),
    acoesEntre(hoje, somarDias(hoje, 45), { ...minha, situacao: { in: ["aprovada", "pendente", "ajuste", "rascunho"] } }),
    admin ? lerPagamentos([id]) : null,
  ]);
  const pessoa = { id: p.id, nome: p.nome, cidade: p.cidade, whatsapp: p.whatsapp, cache: p.cacheCentavos, ativa: p.ativa, exemplo: p.exemplo };
  const [linha] = monitorPromotoras(doPeriodo, deHoje, [{ ...pessoa, ativa: true }]);
  return (
    <PerfilPromotora
      pessoa={{ ...pessoa, observacao: p.observacao }}
      linha={linha}
      acoes={doPeriodo}
      proximas={proximas}
      periodo={periodo}
      pagamento={pagamentos ? (pagamentos[id] ?? null) : undefined}
    />
  );
}
