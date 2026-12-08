import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv, montarPainelAtiv, tituloCidade } from "@/lib/ativacao/regras";
import { PainelAtivacao } from "@/components/ativacao/PainelAtivacao";

/* Painel da Ativação: operação, resultado de campo, qualidade, equipe e dinheiro do período. */

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const um = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function PainelAtivacaoPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const periodo = lerPeriodoAtiv(q.de, q.ate, hojeBR());
  const filtros = { marca: um(q.marca), evento: um(q.evento), cidade: um(q.cidade) };
  const [todas, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), lerCadastros()]);
  const cidades = [...new Set(todas.filter((a) => a.cidade).map((a) => tituloCidade(a.cidade)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const acoes = todas.filter(
    (a) =>
      (!filtros.marca || a.marca?.id === filtros.marca) &&
      (!filtros.evento || a.evento?.id === filtros.evento) &&
      (!filtros.cidade || tituloCidade(a.cidade) === filtros.cidade),
  );
  const dados = montarPainelAtiv(acoes, periodo);
  return (
    <PainelAtivacao
      d={dados}
      filtros={filtros}
      opcoes={{
        marcas: cadastros.marcas.map((m) => ({ valor: m.id, rotulo: m.nome })),
        eventos: cadastros.eventos.map((e) => ({ valor: e.id, rotulo: e.nome })),
        cidades: cidades.map((c) => ({ valor: c, rotulo: c })),
      }}
      vazio={todas.length === 0}
    />
  );
}
