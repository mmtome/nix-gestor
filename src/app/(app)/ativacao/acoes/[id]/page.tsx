import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { INCLUIR_ACAO, acaoParaTela, lerCadastros } from "@/lib/ativacao/dados";
import { DetalheAcao } from "@/components/ativacao/DetalheAcao";

export const metadata = { title: "Ação · Ativação · NIX Gestor" };

type Props = { params: Promise<{ id: string }> };

export default async function AcaoPage({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const [a, historico, cadastros] = await Promise.all([
    db.ativAcao.findUnique({ where: { id }, include: INCLUIR_ACAO }),
    db.ativHistorico.findMany({ where: { acaoId: id }, orderBy: { em: "desc" }, take: 300 }),
    lerCadastros(),
  ]);
  if (!a) notFound();
  return (
    <DetalheAcao
      acao={acaoParaTela(a)}
      historico={historico.map((h) => ({ id: h.id, quem: h.quem, oque: h.oque, de: h.de, para: h.para, nota: h.nota, em: h.em.toISOString() }))}
      cadastros={cadastros}
      admin={user.role === "ADMIN"}
      usuarioAtual={user.id}
    />
  );
}
