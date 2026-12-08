import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros, lerPagamentos, opcoesDeFiltro } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv } from "@/lib/ativacao/regras";
import { aplicarFiltros, lerFiltros, montarFinanceiro } from "@/lib/ativacao/visoes";
import { FinanceiroAtivacao } from "@/components/ativacao/FinanceiroAtivacao";

/* Financeiro: quanto se previu, gastou e voltou, e os cachês da equipe. */

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function FinanceiroPage({ searchParams }: Props) {
  const user = await requireUser();
  const q = await searchParams;
  const periodo = lerPeriodoAtiv(q.de, q.ate, hojeBR(), "mes");
  const filtros = lerFiltros(q);
  const [todas, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), lerCadastros()]);
  const dados = montarFinanceiro(aplicarFiltros(todas, filtros));
  const admin = user.role === "ADMIN";
  // Pix e conta de quem tem cachê no período: só para administrador (quem paga).
  const pagamentos = admin && dados.caches.length ? await lerPagamentos(dados.caches.map((c) => c.id)) : {};
  return <FinanceiroAtivacao d={dados} periodo={periodo} filtros={filtros} opcoes={opcoesDeFiltro(cadastros, todas)} admin={admin} pagamentos={pagamentos} />;
}
