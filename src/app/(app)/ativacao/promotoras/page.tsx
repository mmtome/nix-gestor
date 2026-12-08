import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros, opcoesDeFiltro } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv } from "@/lib/ativacao/regras";
import { aplicarFiltros, lerFiltros, monitorPromotoras } from "@/lib/ativacao/visoes";
import { Promotoras } from "@/components/ativacao/Promotoras";

/* Promotoras: acompanhamento da equipe de campo (hoje e no período). */

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PromotorasPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const hoje = hojeBR();
  const periodo = lerPeriodoAtiv(q.de, q.ate, hoje, "30d");
  const filtros = lerFiltros(q);
  const [todas, deHoje, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), acoesEntre(hoje, hoje), lerCadastros()]);
  const semPessoa = { ...filtros, pessoa: "" };
  const linhas = monitorPromotoras(aplicarFiltros(todas, semPessoa), aplicarFiltros(deHoje, semPessoa), cadastros.promotoras).filter(
    (l) => (!filtros.cidade || l.cidade.toLowerCase() === filtros.cidade.toLowerCase() || l.escaladas > 0) && (!filtros.situacao || l.hoje.estado === filtros.situacao),
  );
  const opcoes = { ...opcoesDeFiltro(cadastros, todas), pessoas: undefined };
  return <Promotoras linhas={linhas} periodo={periodo} filtros={filtros} opcoes={opcoes} />;
}
