/* ============================================================================
   Aba Equipamentos: formas que vão do servidor para a tela e as regras de
   data. Puro (sem imports) para rodar no servidor, no navegador e no
   `npm test`.

   As datas do empréstimo são só de dia ("aaaa-mm-dd"). No banco ficam ao
   meio-dia de Brasília: longe da meia-noite, o dia não muda em fuso nenhum.
   Brasília não tem horário de verão desde 2019, então meio-dia = 15:00 UTC.
   ========================================================================== */

export type EmprestimoTela = {
  id: string;
  equipamentoId: string;
  pessoa: string;
  /** aaaa-mm-dd */
  retirada: string;
  prevista: string | null;
  devolvido: string | null;
  observacao: string;
  obsDevolucao: string;
  registradoPor: string | null;
  devolucaoPor: string | null;
};

export type EquipamentoTela = {
  id: string;
  numero: number;
  nome: string;
  especificacao: string;
  /** URL da foto (com versão, para o cache) ou null. */
  foto: string | null;
  /** Empréstimo em aberto: o item está com alguém. */
  aberto: EmprestimoTela | null;
};

export type Situacao = "disponivel" | "emprestado" | "atrasado";

const FUSO = "America/Sao_Paulo";
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** "aaaa-mm-dd" de um instante, no dia de Brasília. */
export function diaDe(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(d);
}

/** Hoje em Brasília, "aaaa-mm-dd". */
export const hoje = (agora: Date = new Date()) => diaDe(agora);

/** Dia válido no calendário (rejeita 31/02 e afins). */
export function diaValido(dia: string): boolean {
  if (!DIA.test(dia)) return false;
  const d = new Date(`${dia}T15:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia;
}

/** "aaaa-mm-dd" → instante ao meio-dia de Brasília, para gravar. */
export function paraData(dia: string): Date {
  if (!diaValido(dia)) throw new Error(`Data inválida: ${dia}`);
  return new Date(`${dia}T15:00:00Z`);
}

/** "2026-12-03" → "03/12/2026"; com curto, "03/12" quando é do ano corrente. */
export function mostrarDia(dia: string | null, curto = false, agora: Date = new Date()): string {
  if (!dia) return "—";
  const [a, m, d] = dia.split("-");
  if (curto && a === hoje(agora).slice(0, 4)) return `${d}/${m}`;
  return `${d}/${m}/${a}`;
}

/** Atrasado = ainda não voltou e a devolução prevista já passou. */
export function situacao(aberto: Pick<EmprestimoTela, "prevista" | "devolvido"> | null, agora: Date = new Date()): Situacao {
  if (!aberto || aberto.devolvido) return "disponivel";
  if (aberto.prevista && aberto.prevista < hoje(agora)) return "atrasado";
  return "emprestado";
}

/** Dias corridos entre dois "aaaa-mm-dd" (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((paraData(b).getTime() - paraData(a).getTime()) / 86_400_000);
}

/**
 * Confere as datas de um empréstimo. Devolve a mensagem do problema ou null.
 * A retirada não pode ser no futuro: o registro é de quem já pegou.
 */
export function conferirDatas(
  d: { retirada: string; prevista: string | null; devolvido: string | null },
  agora: Date = new Date(),
): string | null {
  if (!diaValido(d.retirada)) return "Informe a data da entrega.";
  if (d.retirada > hoje(agora)) return "A data da entrega não pode ser no futuro.";
  if (d.prevista !== null) {
    if (!diaValido(d.prevista)) return "Data prevista de devolução inválida.";
    if (d.prevista < d.retirada) return "A devolução prevista não pode ser antes da entrega.";
  }
  if (d.devolvido !== null) {
    if (!diaValido(d.devolvido)) return "Data de devolução inválida.";
    if (d.devolvido < d.retirada) return "A devolução não pode ser antes da entrega.";
    if (d.devolvido > hoje(agora)) return "A data da devolução não pode ser no futuro.";
  }
  return null;
}

/** "Nº 07" */
export const etiqueta = (numero: number) => `Nº ${String(numero).padStart(2, "0")}`;

/** Busca sem acento e sem caixa. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}
