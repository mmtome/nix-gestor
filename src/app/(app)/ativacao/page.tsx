import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros, opcoesDeFiltro } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv, montarPainelAtiv } from "@/lib/ativacao/regras";
import { aplicarFiltros, lerFiltros } from "@/lib/ativacao/visoes";
import { PainelAtivacao } from "@/components/ativacao/PainelAtivacao";

/* Painel da Ativação: operação, resultado de campo, qualidade, equipe e dinheiro do período. */

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PainelAtivacaoPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const periodo = lerPeriodoAtiv(q.de, q.ate, hojeBR());
  const filtros = lerFiltros(q);
  const [todas, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), lerCadastros()]);
  const dados = montarPainelAtiv(aplicarFiltros(todas, filtros), periodo);
  return <PainelAtivacao d={dados} filtros={filtros} opcoes={{ ...opcoesDeFiltro(cadastros, todas), pessoas: undefined }} vazio={todas.length === 0} />;
}
