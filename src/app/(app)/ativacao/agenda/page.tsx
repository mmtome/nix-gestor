import { requireUser } from "@/lib/auth";
import { acoesEntre, lerCadastros } from "@/lib/ativacao/dados";
import { diaDaSemana, hojeBR, somarDias } from "@/lib/ativacao/regras";
import { Agenda } from "@/components/ativacao/Agenda";

export const metadata = { title: "Agenda · Ativação · NIX Gestor" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AgendaPage({ searchParams }: Props) {
  await requireUser();
  const q = await searchParams;
  const hoje = hojeBR();
  const mes = typeof q.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(q.mes) ? q.mes : hoje.slice(0, 7);
  const primeiro = `${mes}-01`;
  const [a, m] = mes.split("-").map(Number);
  const ultimo = `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
  // A grade começa na segunda-feira da primeira semana e termina no domingo da última.
  const inicio = somarDias(primeiro, -((diaDaSemana(primeiro) + 6) % 7));
  const fim = somarDias(ultimo, (7 - diaDaSemana(ultimo)) % 7);
  const [acoes, cadastros] = await Promise.all([acoesEntre(inicio, fim), lerCadastros()]);
  return <Agenda mes={mes} inicio={inicio} fim={fim} acoes={acoes} cadastros={cadastros} hoje={hoje} />;
}
