/**
 * Aba Asana — o cálculo das métricas, puro (sem rede e sem banco).
 *
 * Como o Asana da EXP/NIX é montado (lido na API em 12/2026):
 *   - cada PEÇA é uma tarefa do projeto ("STORY DIÁRIO", "CAPA REELS"), com o
 *     tipo na etiqueta (STORY, FEED, REELS, MATERIAL EXTRA…) e prazo com hora;
 *   - as ETAPAS são subtarefas com responsável e prazo próprios: DEMANDAR →
 *     ARTE → ARTE - ALTERAÇÃO 1 → LEGENDA → APROVAÇÃO → PUBLICAÇÃO (vídeo tem
 *     REELS/EDIÇÃO no lugar da arte);
 *   - quem fecha a peça é quem publica; o responsável da peça costuma ser o
 *     atendimento. Por isso "quem fez" é contado pelas etapas, não pela peça.
 *
 * O nome da etapa é livre no Asana, então a classificação é por palavra-chave
 * (classificarEtapa). Datas e horas no fuso de Brasília.
 */

// Com extensão: o teste (node --test, sem bundler) importa este arquivo direto.
import { diaDe, diasDoPeriodo, hojeBR, periodoAnterior, periodoDoPreset, somarDias, type Periodo } from "../painel.ts";

/* ------------------------------------------------------------------ período */

/** Um ano e pouco: o bastante para "este ano" sem a leitura passar do prazo. */
export const MAXIMO_DIAS_ASANA = 400;

/** O período da URL, consertado (sem futuro, início antes do fim, até 400 dias). Sem nada: 30 dias. */
export function lerPeriodoAsana(de: unknown, ate: unknown, hoje = hojeBR()): { periodo: Periodo; ajuste?: string } {
  const ok = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
  if (!ok(de) || !ok(ate)) return { periodo: periodoDoPreset("30d", hoje) };
  let p: Periodo = de <= ate ? { de, ate } : { de: ate, ate: de };
  const ajustes: string[] = [];
  if (p.ate > hoje) {
    p = { ...p, ate: hoje };
    ajustes.push("o fim passou de hoje e foi trazido para hoje");
  }
  if (p.de > p.ate) p = { ...p, de: p.ate };
  if (diasDoPeriodo(p) > MAXIMO_DIAS_ASANA) {
    p = { ...p, de: somarDias(p.ate, -(MAXIMO_DIAS_ASANA - 1)) };
    ajustes.push(`o período foi limitado a ${MAXIMO_DIAS_ASANA} dias`);
  }
  return { periodo: p, ajuste: ajustes.length ? `Ajustei o período: ${ajustes.join("; ")}.` : undefined };
}

/* ------------------------------------------------------------------ entrada */

export type EtapaAsana = {
  gid: string;
  nome: string;
  responsavel: string | null;
  criadaEm: string;
  concluida: boolean;
  concluidaEm: string | null;
  prazoDia: string | null;
  prazoHora: string | null;
};

export type HistoricoPeca = { prazoRemarcado: number; comentarios: number; anexos: number; reaberta: number };

export type PecaAsana = {
  gid: string;
  nome: string;
  url: string | null;
  projeto: string;
  criadaEm: string;
  criadaPor: string | null;
  responsavel: string | null;
  concluida: boolean;
  concluidaEm: string | null;
  concluidaPor: string | null;
  prazoDia: string | null;
  prazoHora: string | null;
  etiquetas: string[];
  /** null = não foi lida (fora do período ou o prazo da leitura acabou). */
  etapas: EtapaAsana[] | null;
  historico: HistoricoPeca | null;
};

/* ------------------------------------------------------------ classificação */

export const ETAPAS = [
  "Demanda",
  "Arte",
  "Alteração",
  "Vídeo",
  "Texto",
  "Revisão",
  "Aprovação",
  "Publicação",
  "Envio",
  "Anúncios",
  "Tráfego interno",
  "Produção",
  "Outras",
] as const;
export type Etapa = (typeof ETAPAS)[number];

/** Maiúsculas, sem acento e sem espaço sobrando: "Arte - alteração 1" → "ARTE - ALTERACAO 1". */
export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/**
 * A etapa pelo nome da subtarefa. A ordem importa: "ARTE - ALTERAÇÃO 1" é
 * alteração, "APROVAÇÃO - ALTERAÇÃO" é aprovação, "CAPA REELS" é arte,
 * "STORY 2" (subir o story) é publicação, "EDIÇÃO STORY" é vídeo.
 */
export function classificarEtapa(nome: string): Etapa {
  const n = normalizar(nome);
  if (/^TRAF/.test(n) || n.includes("TRAFEGO INTERNO")) return "Tráfego interno";
  if (/^APROVA/.test(n)) return "Aprovação";
  if (/ALTERA|AJUSTE|REFAC|REFAZ|CORREC/.test(n)) return "Alteração";
  if (/^DEMAND/.test(n)) return "Demanda";
  if (/^REVIS/.test(n)) return "Revisão";
  if (/^(SUBIR|POSTAR|PUBLIC|PROGRAMA|AGENDA|STORY|ARQUIVAR|FIXAR)/.test(n)) return "Publicação";
  if (/^(ENVIO|ENVIAR)/.test(n)) return "Envio";
  if (/LEGENDA|COPY|ROTEIRO|DESCRICAO|TEXTO|FRASE/.test(n)) return "Texto";
  if (/\b(ARTES?|CAPAS?|THUMB|KV|DESIGN|LAYOUT|BANNER|CARROSSEL|FLYER|CARTAZ|PNG|MOCKUP|ID VISUAL|LOGO)\b/.test(n)) return "Arte";
  if (/\b(REELS?|VIDEOS?|EDICAO|SHORTS|MOTION|ANIMACAO|CORTES?)\b/.test(n)) return "Vídeo";
  if (/^ADS\b|ANUNCIO|IMPULSION|TRAFEGO PAGO/.test(n)) return "Anúncios";
  if (/PRODUCAO|ORCAMENTO/.test(n)) return "Produção";
  return "Outras";
}

/** De que é a alteração pelo nome; null quando não diz ("ALTERAÇÃO 2"). */
export function areaDaAlteracao(nome: string): "Arte" | "Vídeo" | "Texto" | null {
  const n = normalizar(nome);
  if (/REELS?|VIDEO|EDICAO|SHORTS/.test(n)) return "Vídeo";
  if (/LEGENDA|COPY|TEXTO/.test(n)) return "Texto";
  if (/ARTE|CAPA|THUMB|KV|DESIGN/.test(n)) return "Arte";
  return null;
}

const TIPOS_CONHECIDOS: [RegExp, string][] = [
  [/^STOR(Y|IES)$/, "Story"],
  [/^FEED$/, "Feed"],
  [/^REELS?$/, "Reels"],
  [/^CARROSSEL$/, "Carrossel"],
  [/^MATERIAL EXTRA$/, "Material extra"],
  [/^(ADS|ANUNCIOS)$/, "Anúncios"],
  [/^TIK ?TOK/, "TikTok"],
  [/^LINKEDIN$/, "LinkedIn"],
];

/** O tipo da peça pela etiqueta: "STORY " → "Story"; desconhecida fica como está, sem gritar. */
export function tipoDaEtiqueta(etiqueta: string): string {
  const n = normalizar(etiqueta);
  for (const [re, nome] of TIPOS_CONHECIDOS) if (re.test(n)) return nome;
  const t = etiqueta.trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* ------------------------------------------------------------------ tempo */

const BRASILIA = 3 * 3600_000;
const HORA = 3600_000;

/** O instante do prazo: a hora marcada, ou o fim do dia em Brasília. */
export function instanteDoPrazo(x: { prazoDia: string | null; prazoHora: string | null }): number | null {
  if (x.prazoHora) return Date.parse(x.prazoHora);
  if (x.prazoDia) return Date.parse(`${x.prazoDia}T23:59:59Z`) + BRASILIA;
  return null;
}

/**
 * Até 15 min depois da hora marcada conta como no prazo. O prazo da peça é a
 * hora da publicação, e quem publica marca a tarefa logo depois de postar:
 * no Intercursos (11/2026) 26 de 115 peças foram marcadas nesse intervalo.
 */
export const TOLERANCIA_HORAS = 0.25;
export const atrasou = (horas: number) => horas > TOLERANCIA_HORAS;

/** Faixas de atraso, da mais leve à mais pesada (horas, limite superior incluído). */
export const FAIXAS_DE_ATRASO: { rotulo: string; ate: number }[] = [
  { rotulo: "No prazo", ate: TOLERANCIA_HORAS },
  { rotulo: "Até 1 h", ate: 1 },
  { rotulo: "1 a 3 h", ate: 3 },
  { rotulo: "3 a 24 h", ate: 24 },
  { rotulo: "1 a 3 dias", ate: 72 },
  { rotulo: "Mais de 3 dias", ate: Infinity },
];

export function faixasDeAtraso(horas: number[]): number[] {
  const n = FAIXAS_DE_ATRASO.map(() => 0);
  for (const h of horas) n[FAIXAS_DE_ATRASO.findIndex((f) => h <= f.ate)]++;
  return n;
}

/** Atraso em horas, sem tolerância (0 quando entregou antes); null sem prazo ou sem conclusão. */
export function atrasoEmHoras(x: {
  prazoDia: string | null;
  prazoHora: string | null;
  concluidaEm: string | null;
}): number | null {
  const prazo = instanteDoPrazo(x);
  if (prazo === null || !x.concluidaEm) return null;
  return Math.max(0, (Date.parse(x.concluidaEm) - prazo) / HORA);
}

const dentro = (iso: string | null, p: Periodo) => {
  if (!iso) return false;
  const d = diaDe(iso);
  return d >= p.de && d <= p.ate;
};

export function mediana(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
const pct = (a: number, b: number) => (b ? (a / b) * 100 : null);

/* --------------------------------------------------------------- histórico */

export type EventoAsana = { tipo: string; em: string };

/**
 * Resumo do histórico de uma peça. O primeiro "prazo alterado" é o prazo sendo
 * marcado na criação; mudanças até 30 min depois dele são acerto de digitação.
 * Só o que vem depois conta como prazo remarcado.
 */
export function resumirHistorico(eventos: EventoAsana[]): HistoricoPeca {
  const prazos = eventos
    .filter((e) => e.tipo === "due_date_changed")
    .map((e) => Date.parse(e.em))
    .sort((a, b) => a - b);
  const remarcado = prazos.length ? prazos.filter((t) => t - prazos[0] > 30 * 60_000).length : 0;
  const conta = (tipo: string) => eventos.filter((e) => e.tipo === tipo).length;
  return {
    prazoRemarcado: remarcado,
    comentarios: conta("comment_added"),
    anexos: conta("attachment_added"),
    reaberta: conta("marked_incomplete"),
  };
}

/* ------------------------------------------------------------------- saída */

export type Par = { atual: number | null; anterior: number | null };

export type LinhaPessoa = {
  nome: string;
  /** A etapa que a pessoa mais fez no período ("Arte", "Publicação"…). */
  funcao: Etapa | null;
  total: number;
  porEtapa: Partial<Record<Etapa, number>>;
  comPrazo: number;
  noPrazo: number;
  /** Mediana do atraso das que atrasaram. */
  atrasoMedioHoras: number | null;
  /** Etapas abertas com prazo vencido agora (de peças ainda abertas). */
  atrasadasAgora: number;
  /** Etapas abertas com prazo nos próximos 7 dias. */
  proximos7: number;
};

export type LinhaProdutor = { nome: string; feitas: number; alteracoes: number; pecas: number };

export type ItemAtrasado = {
  pessoa: string;
  etapa: string;
  peca: string;
  projeto: string;
  prazo: string;
  horasDeAtraso: number;
  url: string | null;
};

export type DadosAsana = {
  periodo: Periodo;
  anterior: Periodo;
  dias: number;
  geradoEm: string;
  projetos: string[];
  pecas: {
    concluidas: Par;
    noPrazoPct: Par;
    comPrazo: number;
    atrasadas: number;
    atrasoMedioHoras: number | null;
    producaoMedianaHoras: number | null;
    antecedenciaMedianaHoras: number | null;
    emCimaDaHora: number;
    comAntecedencia: number;
    /** Quantas peças em cada faixa de FAIXAS_DE_ATRASO. */
    faixas: number[];
    porTipo: { rotulo: string; valor: number; noPrazoPct: number | null }[];
    abertas: number;
    abertasAtrasadas: number;
    esquecidas: number;
  };
  etapas: {
    lidas: number;
    concluidas: number;
    comPrazo: number;
    noPrazoPct: number | null;
    faixas: number[];
    porEtapa: { etapa: Etapa; n: number; noPrazoPct: number | null; atrasoMedioHoras: number | null }[];
    semResponsavel: number;
  };
  pessoas: LinhaPessoa[];
  artes: LinhaProdutor[];
  videos: LinhaProdutor[];
  refacao: {
    pecasComArte: number;
    pecasComAlteracao: number;
    alteracoes: number;
    porTipo: { tipo: string; pecas: number; comAlteracao: number }[];
  };
  fluxo: { nome: string; horas: number | null; n: number; dica: string }[];
  serie: { rotulo: string; titulo: string; pecas: number; artes: number; videos: number; alteracoes: number }[];
  granularidade: "semana" | "mês";
  mapa: number[][];
  atrasadasAgora: ItemAtrasado[];
  historico: {
    pecas: number;
    comPrazoRemarcado: number;
    remarcacoes: number;
    comentariosPorPeca: number | null;
    anexosPorPeca: number | null;
    reabertas: number;
  } | null;
  solicitantes: { nome: string; n: number }[];
  avisos: string[];
};

/* ---------------------------------------------------------------- montagem */

const SEM = "Sem responsável";

function contar<T>(itens: T[], chave: (x: T) => string | null) {
  const m = new Map<string, number>();
  for (const x of itens) {
    const k = chave(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** Segunda-feira da semana do dia. */
function segunda(iso: string) {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return somarDias(iso, -((dow + 6) % 7));
}

const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function montarDadosAsana(
  todas: PecaAsana[],
  periodo: Periodo,
  opcoes: { projetos: string[]; agora?: Date; avisos?: string[] },
): DadosAsana {
  const agora = opcoes.agora ?? new Date();
  const agoraMs = agora.getTime();
  const hoje = hojeBR(agora);
  const anterior = periodoAnterior(periodo);
  const avisos = [...(opcoes.avisos ?? [])];

  /* ------------------------------------------------------------- peças */
  const doPeriodo = todas.filter((p) => p.concluida && dentro(p.concluidaEm, periodo));
  const doAnterior = todas.filter((p) => p.concluida && dentro(p.concluidaEm, anterior));

  const taxaNoPrazo = (ps: PecaAsana[]) => {
    const com = ps.map(atrasoEmHoras).filter((x): x is number => x !== null);
    return com.length ? pct(com.filter((h) => !atrasou(h)).length, com.length) : null;
  };
  const atrasos = doPeriodo.map(atrasoEmHoras).filter((x): x is number => x !== null);
  const atrasadas = atrasos.filter(atrasou);

  const producao = doPeriodo
    .map((p) => (Date.parse(p.concluidaEm!) - Date.parse(p.criadaEm)) / HORA)
    .filter((h) => h >= 0);
  const antecedencias = doPeriodo
    .map((p) => {
      const prazo = instanteDoPrazo(p);
      return prazo === null ? null : (prazo - Date.parse(p.criadaEm)) / HORA;
    })
    .filter((h): h is number => h !== null && h >= 0);

  const porTipo = new Map<string, PecaAsana[]>();
  for (const p of doPeriodo) {
    const tipos = p.etiquetas.length ? [...new Set(p.etiquetas.map(tipoDaEtiqueta))] : ["Sem etiqueta"];
    for (const t of tipos) porTipo.set(t, [...(porTipo.get(t) ?? []), p]);
  }

  const abertas = todas.filter((p) => !p.concluida);
  const limiteEsquecida = Date.parse(`${somarDias(hoje, -30)}T00:00:00Z`) + BRASILIA;
  const vencidas = abertas.filter((p) => {
    const prazo = instanteDoPrazo(p);
    return prazo !== null && prazo < agoraMs;
  });
  const esquecidas = vencidas.filter((p) => instanteDoPrazo(p)! < limiteEsquecida);

  /* ------------------------------------------------------------- etapas */
  type Item = EtapaAsana & { etapa: Etapa; area: Etapa; peca: PecaAsana };
  const lidas = todas.filter((p) => p.etapas !== null);
  const todasEtapas: Item[] = lidas.flatMap((p) =>
    p.etapas!.map((e) => ({ ...e, etapa: classificarEtapa(e.nome), area: classificarEtapa(e.nome), peca: p })),
  );
  const feitas = todasEtapas.filter((e) => e.concluida && dentro(e.concluidaEm, periodo));

  // Função de cada pessoa: a etapa (fora alteração) que ela mais fez no período.
  const funcao = new Map<string, Etapa>();
  for (const [nome] of contar(feitas, (e) => e.responsavel)) {
    const minhas = feitas.filter((e) => e.responsavel === nome && e.etapa !== "Alteração");
    const top = contar(minhas, (e) => e.etapa)[0];
    if (top) funcao.set(nome, top[0] as Etapa);
  }
  // Alteração sem área no nome ("ALTERAÇÃO 2") é da área de quem fez.
  for (const e of todasEtapas) {
    if (e.etapa !== "Alteração") continue;
    const a = areaDaAlteracao(e.nome) ?? (e.responsavel ? funcao.get(e.responsavel) ?? null : null);
    e.area = a === "Arte" || a === "Vídeo" || a === "Texto" ? a : "Arte";
  }

  const atrasoDe = (e: EtapaAsana) => atrasoEmHoras(e);
  const resumoPrazo = (es: EtapaAsana[]) => {
    const com = es.map(atrasoDe).filter((x): x is number => x !== null);
    const late = com.filter(atrasou);
    return { comPrazo: com.length, noPrazo: com.length - late.length, atrasoMedio: mediana(late), horas: com };
  };

  // Abertas que importam: de peças ainda abertas (etapa esquecida em peça
  // publicada não é trabalho de ninguém).
  const abertasVivas = todasEtapas.filter((e) => !e.concluida && !e.peca.concluida);
  const daqui7 = agoraMs + 7 * 24 * HORA;

  const nomes = new Set<string>([
    ...feitas.map((e) => e.responsavel ?? SEM),
    ...abertasVivas.filter((e) => e.responsavel).map((e) => e.responsavel!),
  ]);
  const pessoas: LinhaPessoa[] = [...nomes].map((nome) => {
    const minhas = feitas.filter((e) => (e.responsavel ?? SEM) === nome);
    const porEtapa: Partial<Record<Etapa, number>> = {};
    for (const e of minhas) porEtapa[e.etapa] = (porEtapa[e.etapa] ?? 0) + 1;
    const r = resumoPrazo(minhas);
    const abertasMinhas = abertasVivas.filter((e) => e.responsavel === nome);
    return {
      nome,
      funcao: funcao.get(nome) ?? null,
      total: minhas.length,
      porEtapa,
      comPrazo: r.comPrazo,
      noPrazo: r.noPrazo,
      atrasoMedioHoras: r.atrasoMedio,
      atrasadasAgora: abertasMinhas.filter((e) => {
        const p = instanteDoPrazo(e);
        return p !== null && p < agoraMs;
      }).length,
      proximos7: abertasMinhas.filter((e) => {
        const p = instanteDoPrazo(e);
        return p !== null && p >= agoraMs && p <= daqui7;
      }).length,
    };
  });
  pessoas.sort((a, b) => b.total - a.total || b.atrasadasAgora - a.atrasadasAgora || a.nome.localeCompare(b.nome));

  const produtores = (etapa: "Arte" | "Vídeo"): LinhaProdutor[] => {
    const m = new Map<string, LinhaProdutor & { _pecas: Set<string> }>();
    for (const e of feitas) {
      const conta = e.etapa === etapa ? "feitas" : e.etapa === "Alteração" && e.area === etapa ? "alteracoes" : null;
      if (!conta) continue;
      const nome = e.responsavel ?? SEM;
      const l = m.get(nome) ?? { nome, feitas: 0, alteracoes: 0, pecas: 0, _pecas: new Set<string>() };
      l[conta]++;
      l._pecas.add(e.peca.gid);
      m.set(nome, l);
    }
    return [...m.values()]
      .map(({ _pecas, ...l }) => ({ ...l, pecas: _pecas.size }))
      .sort((a, b) => b.feitas - a.feitas || b.alteracoes - a.alteracoes);
  };

  /* ------------------------------------------------------------ refação */
  const pecasLidasDoPeriodo = doPeriodo.filter((p) => p.etapas !== null);
  const temArte = (p: PecaAsana) => p.etapas!.some((e) => classificarEtapa(e.nome) === "Arte");
  const nAlteracoes = (p: PecaAsana) => p.etapas!.filter((e) => classificarEtapa(e.nome) === "Alteração").length;
  const comArte = pecasLidasDoPeriodo.filter(temArte);
  const refacaoPorTipo = new Map<string, { pecas: number; comAlteracao: number }>();
  for (const p of comArte) {
    const tipos = p.etiquetas.length ? [...new Set(p.etiquetas.map(tipoDaEtiqueta))] : ["Sem etiqueta"];
    for (const t of tipos) {
      const r = refacaoPorTipo.get(t) ?? { pecas: 0, comAlteracao: 0 };
      r.pecas++;
      if (nAlteracoes(p) > 0) r.comAlteracao++;
      refacaoPorTipo.set(t, r);
    }
  }

  /* -------------------------------------------------------------- fluxo */
  const passos = { demandaArte: [] as number[], arteAprovacao: [] as number[], aprovacaoPublicacao: [] as number[] };
  for (const p of pecasLidasDoPeriodo) {
    const quando = (et: Etapa, qual: "primeira" | "ultima") => {
      const ts = p.etapas!
        .filter((e) => e.concluidaEm && classificarEtapa(e.nome) === et)
        .map((e) => Date.parse(e.concluidaEm!))
        .sort((a, b) => a - b);
      return ts.length ? (qual === "primeira" ? ts[0] : ts[ts.length - 1]) : null;
    };
    const dem = quando("Demanda", "ultima");
    const arte = quando("Arte", "primeira") ?? quando("Vídeo", "primeira");
    const aprov = quando("Aprovação", "ultima");
    const fim = Date.parse(p.concluidaEm!);
    if (dem !== null && arte !== null && arte >= dem) passos.demandaArte.push((arte - dem) / HORA);
    if (arte !== null && aprov !== null && aprov >= arte) passos.arteAprovacao.push((aprov - arte) / HORA);
    if (aprov !== null && fim >= aprov) passos.aprovacaoPublicacao.push((fim - aprov) / HORA);
  }
  const fluxo = [
    { nome: "Demanda → 1ª arte", v: passos.demandaArte, dica: "Da demanda passada até a primeira versão da arte (ou do vídeo)." },
    { nome: "1ª arte → aprovação", v: passos.arteAprovacao, dica: "Da primeira versão até a aprovação, com as alterações no meio." },
    { nome: "Aprovação → publicação", v: passos.aprovacaoPublicacao, dica: "Da aprovação até a peça ser concluída (publicada)." },
    { nome: "Pedido → publicação", v: producao, dica: "Da criação da tarefa no Asana até a conclusão da peça." },
  ].map((f) => ({ nome: f.nome, horas: mediana(f.v), n: f.v.length, dica: f.dica }));

  /* -------------------------------------------------------------- série */
  const dias = diasDoPeriodo(periodo);
  const granularidade: "semana" | "mês" = dias > 120 ? "mês" : "semana";
  const faixas: { de: string; ate: string; rotulo: string; titulo: string }[] = [];
  if (granularidade === "semana") {
    for (let ini = segunda(periodo.de); ini <= periodo.ate; ini = somarDias(ini, 7)) {
      const de = ini < periodo.de ? periodo.de : ini;
      const fimSemana = somarDias(ini, 6);
      const ate = fimSemana > periodo.ate ? periodo.ate : fimSemana;
      faixas.push({ de, ate, rotulo: diaMes(de), titulo: de === ate ? diaMes(de) : `${diaMes(de)} a ${diaMes(ate)}` });
    }
  } else {
    for (let ini = periodo.de.slice(0, 7) + "-01"; ini <= periodo.ate; ) {
      const [a, m] = ini.split("-").map(Number);
      const prox = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
      const de = ini < periodo.de ? periodo.de : ini;
      const fimMes = somarDias(prox, -1);
      const ate = fimMes > periodo.ate ? periodo.ate : fimMes;
      faixas.push({ de, ate, rotulo: `${MESES[m - 1]}/${String(a).slice(2)}`, titulo: `${MESES[m - 1]} de ${a}` });
      ini = prox;
    }
  }
  const serie = faixas.map((f) => {
    const naFaixa = (iso: string | null) => !!iso && diaDe(iso) >= f.de && diaDe(iso) <= f.ate;
    const ets = feitas.filter((e) => naFaixa(e.concluidaEm));
    return {
      rotulo: f.rotulo,
      titulo: f.titulo,
      pecas: doPeriodo.filter((p) => naFaixa(p.concluidaEm)).length,
      artes: ets.filter((e) => e.etapa === "Arte").length,
      videos: ets.filter((e) => e.etapa === "Vídeo").length,
      alteracoes: ets.filter((e) => e.etapa === "Alteração").length,
    };
  });

  /* --------------------------------------------------------------- mapa */
  const mapa = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const e of feitas) {
    const t = new Date(Date.parse(e.concluidaEm!) - BRASILIA);
    mapa[t.getUTCDay()][t.getUTCHours()]++;
  }

  /* ------------------------------------------------------ atrasadas agora */
  const atrasadasAgora: ItemAtrasado[] = abertasVivas
    .map((e) => ({ e, prazo: instanteDoPrazo(e) }))
    .filter((x): x is { e: Item; prazo: number } => x.prazo !== null && x.prazo < agoraMs)
    .map(({ e, prazo }) => ({
      pessoa: e.responsavel ?? SEM,
      etapa: e.nome.trim(),
      peca: e.peca.nome.trim(),
      projeto: e.peca.projeto,
      prazo: diaDe(prazo),
      horasDeAtraso: (agoraMs - prazo) / HORA,
      url: e.peca.url,
    }))
    .filter((x) => x.horasDeAtraso <= 30 * 24)
    .sort((a, b) => b.horasDeAtraso - a.horasDeAtraso);

  /* ---------------------------------------------------------- histórico */
  const comHistorico = doPeriodo.filter((p) => p.historico);
  const historico = comHistorico.length
    ? {
        pecas: comHistorico.length,
        comPrazoRemarcado: comHistorico.filter((p) => p.historico!.prazoRemarcado > 0).length,
        remarcacoes: comHistorico.reduce((s, p) => s + p.historico!.prazoRemarcado, 0),
        comentariosPorPeca: media(comHistorico.map((p) => p.historico!.comentarios)),
        anexosPorPeca: media(comHistorico.map((p) => p.historico!.anexos)),
        reabertas: comHistorico.filter((p) => p.historico!.reaberta > 0).length,
      }
    : null;

  if (doPeriodo.length && pecasLidasDoPeriodo.length < doPeriodo.length) {
    avisos.push(
      `As etapas de ${doPeriodo.length - pecasLidasDoPeriodo.length} das ${doPeriodo.length} peças não foram lidas a tempo: ranking, artes e refação contam só as outras. Tente "Atualizar" ou um período menor.`,
    );
  }

  const resumoTodas = resumoPrazo(feitas);
  return {
    periodo,
    anterior,
    dias,
    geradoEm: agora.toISOString(),
    projetos: opcoes.projetos,
    pecas: {
      concluidas: { atual: doPeriodo.length, anterior: doAnterior.length },
      noPrazoPct: { atual: taxaNoPrazo(doPeriodo), anterior: taxaNoPrazo(doAnterior) },
      comPrazo: atrasos.length,
      atrasadas: atrasadas.length,
      atrasoMedioHoras: mediana(atrasadas),
      producaoMedianaHoras: mediana(producao),
      antecedenciaMedianaHoras: mediana(antecedencias),
      emCimaDaHora: antecedencias.filter((h) => h < 24).length,
      comAntecedencia: antecedencias.length,
      faixas: faixasDeAtraso(atrasos),
      porTipo: [...porTipo]
        .map(([rotulo, ps]) => ({ rotulo, valor: ps.length, noPrazoPct: taxaNoPrazo(ps) }))
        .sort((a, b) => b.valor - a.valor),
      abertas: abertas.length,
      abertasAtrasadas: vencidas.length - esquecidas.length,
      esquecidas: esquecidas.length,
    },
    etapas: {
      lidas: pecasLidasDoPeriodo.length,
      concluidas: feitas.length,
      comPrazo: resumoTodas.comPrazo,
      noPrazoPct: pct(resumoTodas.noPrazo, resumoTodas.comPrazo),
      faixas: faixasDeAtraso(resumoTodas.horas),
      porEtapa: ETAPAS.map((etapa) => {
        const es = feitas.filter((e) => e.etapa === etapa);
        const r = resumoPrazo(es);
        return { etapa, n: es.length, noPrazoPct: pct(r.noPrazo, r.comPrazo), atrasoMedioHoras: r.atrasoMedio };
      }).filter((x) => x.n > 0),
      semResponsavel: feitas.filter((e) => !e.responsavel).length,
    },
    pessoas,
    artes: produtores("Arte"),
    videos: produtores("Vídeo"),
    refacao: {
      pecasComArte: comArte.length,
      pecasComAlteracao: comArte.filter((p) => nAlteracoes(p) > 0).length,
      alteracoes: comArte.reduce((s, p) => s + nAlteracoes(p), 0),
      porTipo: [...refacaoPorTipo].map(([tipo, r]) => ({ tipo, ...r })).sort((a, b) => b.pecas - a.pecas),
    },
    fluxo,
    serie,
    granularidade,
    mapa,
    atrasadasAgora,
    historico,
    solicitantes: contar(doPeriodo, (p) => p.criadaPor).map(([nome, n]) => ({ nome, n })),
    avisos,
  };
}

/* ---------------------------------------------------------------- textos */

/** "45 min", "5 h", "2,5 dias". */
export function horasPorExtenso(h: number | null): string {
  if (h === null) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  const d = h / 24;
  return `${d.toLocaleString("pt-BR", { maximumFractionDigits: d < 10 ? 1 : 0 })} dias`;
}
