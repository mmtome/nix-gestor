import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros } from "@/lib/ativacao/dados";
import { hojeBR, lerPeriodoAtiv } from "@/lib/ativacao/regras";
import { ListaAcoes } from "@/components/ativacao/ListaAcoes";

export const metadata = { title: "Ações · Ativação · NIX Gestor" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AcoesPage({ searchParams }: Props) {
  const user = await requireUser();
  const q = await searchParams;
  const periodo = lerPeriodoAtiv(q.de, q.ate, hojeBR());
  const [acoes, cadastros] = await Promise.all([acoesEntre(periodo.de, periodo.ate), lerCadastros()]);
  return (
    <ListaAcoes
      acoes={acoes}
      periodo={periodo}
      cadastros={cadastros}
      usuarioAtual={user.id}
      novaAberta={q.nova === "1"}
      diaNova={typeof q.dia === "string" ? q.dia : undefined}
      eventoNova={typeof q.evento === "string" ? q.evento : undefined}
      filtroEvento={q.nova !== "1" && typeof q.evento === "string" ? q.evento : ""}
      filtroProjeto={typeof q.projeto === "string" ? q.projeto : ""}
    />
  );
}
