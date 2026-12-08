import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv, montarPainelAtiv, periodoDoPreset } from "@/lib/ativacao/regras";
import { RelatorioMarca } from "@/components/ativacao/RelatorioMarca";

export const metadata = { title: "Relatório para a marca · Ativação · NIX Gestor" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/* Relatório para a marca: escolhe a marca, o período (e o evento) e sai o PDF, sem custos. */
export default async function RelatorioPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const hoje = hojeBR();
  const periodo = q.de && q.ate ? lerPeriodoAtiv(q.de, q.ate, hoje) : periodoDoPreset("30d", hoje);
  const marca = typeof q.marca === "string" ? q.marca : "";
  const evento = typeof q.evento === "string" ? q.evento : "";
  const cadastros = await lerCadastros();
  const acoes = marca
    ? (await acoesEntre(periodo.de, periodo.ate, { marcaId: marca, ...(evento ? { eventoId: evento } : {}) })).filter(
        (a) => !["rascunho", "pendente", "ajuste", "reprovada"].includes(a.situacao),
      )
    : [];
  return (
    <RelatorioMarca
      periodo={periodo}
      marca={cadastros.marcas.find((m) => m.id === marca) ?? null}
      evento={cadastros.eventos.find((e) => e.id === evento) ?? null}
      marcas={cadastros.marcas.map((m) => ({ id: m.id, nome: m.nome }))}
      eventos={cadastros.eventos.map((e) => ({ id: e.id, nome: e.nome }))}
      acoes={acoes}
      dados={marca ? montarPainelAtiv(acoes, periodo) : null}
      geradoEm={hoje}
    />
  );
}
