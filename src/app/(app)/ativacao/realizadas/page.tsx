import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros, opcoesDeFiltro } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv } from "@/lib/ativacao/regras";
import { aplicarFiltros, lerFiltros, linhasRealizadas } from "@/lib/ativacao/visoes";
import { AcoesRealizadas } from "@/components/ativacao/AcoesRealizadas";

/* Ações realizadas: o que foi a campo no período, com horário real, equipe, números, fotos e ocorrências. */

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function RealizadasPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const periodo = lerPeriodoAtiv(q.de, q.ate, hojeBR(), "7d");
  const filtros = lerFiltros(q);
  const [todas, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), lerCadastros()]);
  const linhas = linhasRealizadas(aplicarFiltros(todas, filtros), filtros.situacao);
  return <AcoesRealizadas linhas={linhas} periodo={periodo} filtros={filtros} opcoes={opcoesDeFiltro(cadastros, todas)} />;
}
