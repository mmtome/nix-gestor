import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros, opcoesDeFiltro } from "@/lib/ativacao/dados";
import { diaValido, hojeBR } from "@/lib/ativacao/regras";
import { aplicarFiltros, lerFiltros, montarMapa } from "@/lib/ativacao/visoes";
import { MapaOperacional } from "@/components/ativacao/MapaOperacional";

/* Mapa operacional: as ações do dia no mapa e a equipe em campo agora. */

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function MapaPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const hoje = hojeBR();
  const dia = typeof q.dia === "string" && diaValido(q.dia) ? q.dia : hoje;
  const filtros = lerFiltros(q);
  const [doDia, cadastros] = await Promise.all([acoesEntre(dia, dia), lerCadastros()]);
  const dados = montarMapa(aplicarFiltros(doDia, filtros), dia);
  return <MapaOperacional d={dados} hoje={hoje} filtros={filtros} opcoes={opcoesDeFiltro(cadastros, doDia)} />;
}
