import type { Emprestimo } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { diaDe, type EmprestimoTela, type EquipamentoTela } from "@/lib/equipamentos";
import { Equipamentos } from "@/components/equipamentos/Equipamentos";

/* ============================================================================
   Aba Equipamentos: o inventário da NIX, com foto, e quem pegou cada item
   emprestado (data, nome e equipamento).
   ========================================================================== */

export const metadata = { title: "Equipamentos · NIX Gestor" };

const HISTORICO = 1000;

export default async function EquipamentosPage() {
  const user = await requireUser();

  const [equipamentos, emprestimos, usuarios] = await Promise.all([
    db.equipamento.findMany({ orderBy: { numero: "asc" } }),
    db.emprestimo.findMany({ orderBy: [{ retiradaEm: "desc" }, { createdAt: "desc" }], take: HISTORICO }),
    db.user.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
  ]);

  const lista = emprestimos.map(paraTela);
  const abertos = new Map(lista.filter((e) => !e.devolvido).map((e) => [e.equipamentoId, e]));

  const itens: EquipamentoTela[] = equipamentos.map((e) => ({
    id: e.id,
    numero: e.numero,
    nome: e.nome,
    especificacao: e.especificacao,
    foto: e.fotoKey ? `/api/equipamentos/${e.id}/foto?v=${versao(e.fotoKey)}` : null,
    aberto: abertos.get(e.id) ?? null,
  }));

  // Sugestões para "Quem pegou": a equipe do gestor e quem já pegou antes.
  const pessoas = [...new Set([...usuarios.map((u) => u.name), ...lista.map((e) => e.pessoa)])].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );

  return <Equipamentos itens={itens} emprestimos={lista} pessoas={pessoas} admin={user.role === "ADMIN"} />;
}

function paraTela(e: Emprestimo): EmprestimoTela {
  return {
    id: e.id,
    equipamentoId: e.equipamentoId,
    pessoa: e.pessoa,
    retirada: diaDe(e.retiradaEm),
    prevista: e.previstaEm ? diaDe(e.previstaEm) : null,
    devolvido: e.devolvidoEm ? diaDe(e.devolvidoEm) : null,
    observacao: e.observacao,
    obsDevolucao: e.obsDevolucao,
    registradoPor: e.registradoPor,
    devolucaoPor: e.devolucaoPor,
  };
}

/** Versão curta da foto para a URL (a chave muda a cada envio). */
function versao(chave: string): string {
  let h = 5381;
  for (let i = 0; i < chave.length; i++) h = ((h << 5) + h + chave.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
