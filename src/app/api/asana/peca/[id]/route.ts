import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { assertProjectAccess } from "@/lib/permissions";
import { classeDoArquivo } from "@/lib/asana/espelhoRegras";

/** Tudo de uma peça do espelho do Asana, para o painel que abre no Calendário. */

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Entre no gestor de novo." }, { status: 401 });

  const { id } = await params;
  const p = await db.asanaPeca.findUnique({
    where: { id },
    include: { anexos: { orderBy: [{ criadoEm: "asc" }] } },
  });
  if (!p) return NextResponse.json({ error: "Esta peça não está mais no espelho (pode ter saído do Asana)." }, { status: 404 });
  try {
    await assertProjectAccess(user, p.projectId, false);
  } catch {
    return NextResponse.json({ error: "Sem acesso a este projeto." }, { status: 403 });
  }

  return NextResponse.json({
    id: p.id,
    nome: p.nome,
    tipo: p.tipo,
    origemNome: p.origemNome,
    // A seção padrão do Asana ("Seção sem título" / "Untitled section") não diz nada.
    secao: p.secao && !/^(se[cç][aã]o sem t[ií]tulo|untitled section|\(no section\))$/i.test(p.secao) ? p.secao : null,
    url: p.url,
    descricao: p.descricao,
    etiquetas: p.etiquetas,
    responsavel: p.responsavel,
    criadaPor: p.criadaPor,
    criadaEm: p.criadaEm,
    prazoDia: p.prazoDia,
    prazoHora: p.prazoHora,
    concluida: p.concluida,
    concluidaEm: p.concluidaEm,
    concluidaPor: p.concluidaPor,
    campos: p.campos,
    etapas: p.etapas,
    comentarios: p.comentarios,
    detalheEm: p.detalheEm,
    atualizadaEm: p.atualizadaEm,
    anexos: p.anexos.map((a) => ({
      id: a.id,
      nome: a.nome,
      classe: classeDoArquivo(a.tipoMime, a.nome),
      tamanho: a.tamanho,
      etapaNome: a.etapaNome,
      criadoEm: a.criadoEm,
      copiado: !!a.arquivoKey,
      mini: !!a.miniKey,
      host: a.host,
      link: a.linkExterno,
      erro: a.arquivoKey ? null : a.erro,
      desistiu: !a.arquivoKey && a.tentativas >= 3,
    })),
  });
}
