import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros, opcoesDeFiltro } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv } from "@/lib/ativacao/regras";
import { aplicarFiltros, lerFiltros, montarIndicadores } from "@/lib/ativacao/visoes";
import { Indicadores } from "@/components/ativacao/Indicadores";

/* Indicadores: o resultado das ações do período em gráficos. */

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function IndicadoresPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const periodo = lerPeriodoAtiv(q.de, q.ate, hojeBR(), "30d");
  const filtros = lerFiltros(q);
  const [todas, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), lerCadastros()]);
  const dados = montarIndicadores(aplicarFiltros(todas, filtros), periodo);
  return <Indicadores d={dados} filtros={filtros} opcoes={opcoesDeFiltro(cadastros, todas)} vazio={todas.length === 0} />;
}
