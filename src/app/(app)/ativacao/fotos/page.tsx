import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros, opcoesDeFiltro } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv } from "@/lib/ativacao/regras";
import { aplicarFiltros, lerFiltros, listarFotos } from "@/lib/ativacao/visoes";
import { FotosDasAcoes } from "@/components/ativacao/FotosDasAcoes";

/* Fotos das ações: galeria de tudo o que a equipe mandou pelo app. */

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function FotosPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const periodo = lerPeriodoAtiv(q.de, q.ate, hojeBR(), "7d");
  const filtros = lerFiltros(q);
  const [todas, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), lerCadastros()]);
  const fotos = listarFotos(aplicarFiltros(todas, { ...filtros, pessoa: "" }), filtros);
  return <FotosDasAcoes fotos={fotos} periodo={periodo} filtros={filtros} opcoes={opcoesDeFiltro(cadastros, todas)} />;
}
