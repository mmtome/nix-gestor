/**
 * Espelho do Asana — o que a tela usa (sem nada de servidor, pode ir para o
 * navegador): os tipos das peças no Calendário e a cor de cada tipo.
 */

/** Uma peça do Asana no Calendário (só o resumo; o resto vem ao abrir). */
export type PecaCalendario = {
  id: string;
  nome: string;
  tipo: string | null;
  /** Dia no calendário (aaaa-mm-dd, Brasília); null = "Sem data". */
  dia: string | null;
  hora: string | null;
  /** Sem prazo no Asana: caiu no dia da conclusão. */
  peloFim: boolean;
  concluida: boolean;
  etapasFeitas: number;
  etapasTotal: number;
  anexos: number;
  responsavel: string | null;
};

export type StatusEspelho = {
  lidaEm: string | null;
  rodando: boolean;
  erro: string | null;
  faltamLer: number;
  faltamCopiar: number;
};

export type EspelhoNoCalendario = { pecas: PecaCalendario[]; status: StatusEspelho };

/** Cor de cada tipo (as mesmas séries do Dashboard, validadas no fundo escuro). */
export const COR_DO_TIPO: Record<string, string> = {
  Story: "#B06BDB",
  Feed: "#2FA08C",
  Reels: "#E0600A",
  Carrossel: "#C88500",
};
export const COR_OUTROS = "#8C8496";
export const corDoTipo = (tipo: string | null) => (tipo && COR_DO_TIPO[tipo]) || COR_OUTROS;
