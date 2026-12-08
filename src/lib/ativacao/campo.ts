import "server-only";
import { db } from "@/lib/db";
import { aceitaCampo, diaDe, ehSituacao, hojeBR, mostrarDia, somarDias } from "./regras";

/* App de campo: a conferência do link, usada pelas ações e pelas rotas de foto. */

/** A escala do link, conferindo se a ação está aberta para o campo. */
export async function escalaDoLink(token: string, para: "checkin" | "editar") {
  if (typeof token !== "string" || token.length < 16 || token.length > 64) throw new Error("Link inválido.");
  const e = await db.ativEscala.findUnique({ where: { token }, include: { acao: true, promotora: true } });
  if (!e) throw new Error("Este link não vale mais. Peça o link novo para a equipe.");
  if (!ehSituacao(e.acao.situacao) || !aceitaCampo(e.acao.situacao)) {
    throw new Error("Esta ação não está liberada para o campo (ainda não aprovada ou foi cancelada).");
  }
  const dia = diaDe(e.acao.data);
  const hoje = hojeBR();
  if (hoje < dia) throw new Error(`O check-in abre no dia da ação (${mostrarDia(dia)}).`);
  const limite = somarDias(dia, para === "checkin" ? 1 : 2);
  if (hoje > limite) throw new Error("O prazo para registrar esta ação acabou. Fale com a equipe da NIX.");
  return e;
}
