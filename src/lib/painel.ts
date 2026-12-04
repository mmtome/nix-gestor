/**
 * Dashboard de resultados — tipos, período e textos.
 *
 * O relatório olha um mês fechado; o dashboard olha qualquer faixa de datas
 * e compara com a faixa do mesmo tamanho logo antes dela. Os números são os
 * mesmos do relatório (mesmas métricas da Meta, mesmas contas), só que pedidos
 * para o período escolhido.
 *
 * Tudo aqui é puro, para rodar no servidor e no navegador: o filtro de datas
 * (cliente) e a montagem dos dados (servidor) usam as mesmas funções.
 */

// Com extensão: o teste (node --test, sem bundler) importa este arquivo direto.
import { duracao, type Comunidade, type Fatia, type MediaPorGrupo, type PontoHora } from "./relatorio.ts";
import type { DirectMes } from "./direct";

/* ------------------------------------------------------------------ período */

/** Datas em AAAA-MM-DD, no horário de Brasília, com as duas pontas incluídas. */
export type Periodo = { de: string; ate: string };

const BRASILIA = 3 * 3600_000; // sem horário de verão desde 2019
const DIA = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Hoje em Brasília, AAAA-MM-DD. */
export const hojeBR = (agora = new Date()) => new Date(agora.getTime() - BRASILIA).toISOString().slice(0, 10);

export function somarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Quantos dias o período tem, contando as duas pontas. */
export const diasDoPeriodo = (p: Periodo) =>
  Math.round((Date.parse(`${p.ate}T00:00:00Z`) - Date.parse(`${p.de}T00:00:00Z`)) / DIA) + 1;

/** O instante em que o dia começa em Brasília. */
export const inicioDoDia = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + BRASILIA);

/** O dia (AAAA-MM-DD, Brasília) de um instante. */
export const diaDe = (t: Date | number | string) => new Date(new Date(t).getTime() - BRASILIA).toISOString().slice(0, 10);

/** A Meta guarda as métricas de conta por 2 anos. */
export const LIMITE_DIAS_ATRAS = 730;
/** Um ano e um pouco: o bastante para "este ano" e para comparar trimestres. */
export const MAXIMO_DE_DIAS = 400;

export const PRESETS = [
  { id: "7d", rotulo: "7 dias" },
  { id: "30d", rotulo: "30 dias" },
  { id: "90d", rotulo: "90 dias" },
  { id: "mes", rotulo: "Este mês" },
  { id: "mes-passado", rotulo: "Mês passado" },
  { id: "ano", rotulo: "Este ano" },
] as const;

export type Preset = (typeof PRESETS)[number]["id"];

export function periodoDoPreset(id: Preset, hoje = hojeBR()): Periodo {
  const [a, m] = hoje.split("-").map(Number);
  const mm = (n: number) => String(n).padStart(2, "0");
  // "Últimos N dias" terminam ontem, como no Instagram: hoje ainda está pela
  // metade e a Meta atrasa, o que puxaria a comparação para baixo.
  const ontem = somarDias(hoje, -1);
  switch (id) {
    case "7d":
      return { de: somarDias(hoje, -7), ate: ontem };
    case "30d":
      return { de: somarDias(hoje, -30), ate: ontem };
    case "90d":
      return { de: somarDias(hoje, -90), ate: ontem };
    case "mes":
      return { de: `${a}-${mm(m)}-01`, ate: hoje };
    case "mes-passado": {
      const [pa, pm] = m === 1 ? [a - 1, 12] : [a, m - 1];
      const ultimo = new Date(Date.UTC(pa, pm, 0)).getUTCDate();
      return { de: `${pa}-${mm(pm)}-01`, ate: `${pa}-${mm(pm)}-${mm(ultimo)}` };
    }
    case "ano":
      return { de: `${a}-01-01`, ate: hoje };
  }
}

export function presetDoPeriodo(p: Periodo, hoje = hojeBR()): Preset | null {
  return PRESETS.find((x) => {
    const q = periodoDoPreset(x.id, hoje);
    return q.de === p.de && q.ate === p.ate;
  })?.id ?? null;
}

const valida = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !Number.isNaN(Date.parse(s));

/**
 * O período pedido na URL, consertado: sem futuro, sem passar de 2 anos atrás,
 * com no máximo ~1 ano e com o início antes do fim. Sem nada válido, os
 * últimos 30 dias. `ajuste` explica o que mudou, para a tela avisar.
 */
export function lerPeriodo(de: unknown, ate: unknown, hoje = hojeBR()): { periodo: Periodo; ajuste?: string } {
  if (!valida(de) || !valida(ate)) return { periodo: periodoDoPreset("30d", hoje) };

  let p: Periodo = de <= ate ? { de, ate } : { de: ate, ate: de };
  const ajustes: string[] = [];
  if (p.ate > hoje) {
    p = { ...p, ate: hoje };
    ajustes.push("o fim passou de hoje e foi trazido para hoje");
  }
  if (p.de > p.ate) p = { ...p, de: p.ate };
  const minimo = somarDias(hoje, -LIMITE_DIAS_ATRAS);
  if (p.de < minimo) {
    p = { ...p, de: minimo };
    ajustes.push("a Meta só guarda 2 anos, então o início foi trazido para " + dataCurta(minimo));
  }
  if (diasDoPeriodo(p) > MAXIMO_DE_DIAS) {
    p = { ...p, de: somarDias(p.ate, -(MAXIMO_DE_DIAS - 1)) };
    ajustes.push(`o período foi limitado a ${MAXIMO_DE_DIAS} dias`);
  }
  return { periodo: p, ajuste: ajustes.length ? `Ajustei o período: ${ajustes.join("; ")}.` : undefined };
}

/** A faixa do mesmo tamanho logo antes — a base de todas as comparações. */
export function periodoAnterior(p: Periodo): Periodo {
  const n = diasDoPeriodo(p);
  return { de: somarDias(p.de, -n), ate: somarDias(p.de, -1) };
}

/* ---------------------------------------------------------------- textos */

const MESES_EXTENSO = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "30/11/2026" */
export const dataCurta = (iso: string) => iso.split("-").reverse().join("/");

/** "30/11" */
export const diaMes = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

/** "1 a 30 de novembro de 2026", "15 de outubro a 30 de novembro de 2026"… */
export function periodoPorExtenso(p: Periodo): string {
  const [a1, m1, d1] = p.de.split("-").map(Number);
  const [a2, m2, d2] = p.ate.split("-").map(Number);
  const mes = (m: number) => MESES_EXTENSO[m - 1];
  if (p.de === p.ate) return `${d1} de ${mes(m1)} de ${a1}`;
  if (a1 === a2 && m1 === m2) return `${d1} a ${d2} de ${mes(m2)} de ${a2}`;
  if (a1 === a2) return `${d1} de ${mes(m1)} a ${d2} de ${mes(m2)} de ${a2}`;
  return `${d1} de ${mes(m1)} de ${a1} a ${d2} de ${mes(m2)} de ${a2}`;
}

/* ------------------------------------------------------- agrupamento */

export type Granularidade = "dia" | "semana" | "mes";

/** Até 2 meses, um ponto por dia; até ~6 meses, por semana; acima, por mês. */
export const granularidadeDe = (dias: number): Granularidade => (dias <= 62 ? "dia" : dias <= 190 ? "semana" : "mes");

export type Faixa = { rotulo: string; de: string; ate: string };

/** Os pontos do gráfico de evolução: cada um cobre um dia, 7 dias ou um mês. */
export function faixasDoPeriodo(p: Periodo, g = granularidadeDe(diasDoPeriodo(p))): Faixa[] {
  const faixas: Faixa[] = [];
  if (g === "mes") {
    let [a, m] = p.de.split("-").map(Number);
    for (;;) {
      const primeiro = `${a}-${String(m).padStart(2, "0")}-01`;
      const ultimo = `${a}-${String(m).padStart(2, "0")}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
      const de = primeiro < p.de ? p.de : primeiro;
      const ate = ultimo > p.ate ? p.ate : ultimo;
      faixas.push({ rotulo: `${MESES_EXTENSO[m - 1].slice(0, 3)}/${String(a).slice(2)}`, de, ate });
      if (ultimo >= p.ate) break;
      [a, m] = m === 12 ? [a + 1, 1] : [a, m + 1];
    }
    return faixas;
  }
  const passo = g === "semana" ? 7 : 1;
  for (let de = p.de; de <= p.ate; de = somarDias(de, passo)) {
    const fim = somarDias(de, passo - 1);
    faixas.push({ rotulo: diaMes(de), de, ate: fim > p.ate ? p.ate : fim });
  }
  return faixas;
}

/* -------------------------------------------------------------------- dados */

/** Um número do período e o mesmo número no período anterior. */
export type Par = { atual: number | null; anterior: number | null };

export const CHAVES_KPI = [
  "visualizacoes",
  "alcance",
  "engajadas",
  "interacoes",
  "curtidas",
  "comentarios",
  "compartilhamentos",
  "salvos",
  "respostasStories",
  "cliquesLink",
  "taxaEngajamento",
  "frequencia",
  "seguidoresFim",
  "saldo",
  "ganhos",
  "perdidos",
  "crescimento",
  "posts",
  "reels",
  "carrosseis",
  "fotos",
  "stories",
  "mediaViewPost",
  "mediaViewReels",
  "mediaViewStories",
  "mediaInterPost",
  "directRecebidas",
  "directConversas",
] as const;

export type ChaveKpi = (typeof CHAVES_KPI)[number];

export type PostPainel = {
  id: string;
  /** ISO do momento da publicação. */
  data: string;
  formato: string;
  legenda: string;
  views: number;
  interacoes: number;
  curtidas: number;
  comentarios: number;
  compartilhamentos: number;
  salvos: number;
  /** Miniatura pelo proxy do gestor (o endereço da Meta expira). */
  imagem: string;
  link?: string;
  /** Mesma legenda, dia e formato de outro post mais visto: fora dos destaques. */
  repetido: boolean;
  /** Teve anúncio (a Meta listou em boost_ads_list): os números acima são só os orgânicos. */
  turbinado: boolean;
};

export type PontoSerie = Faixa & {
  /** Alcance diário da conta, somado na faixa (null quando a Meta não deu). */
  alcance: number | null;
  /** O mesmo, na faixa correspondente do período anterior. */
  alcanceAnterior: number | null;
  /** Visualizações dos posts publicados na faixa. */
  viewsPosts: number;
  posts: number;
  stories: number;
  recebidas: number;
  enviadas: number;
  /** Novos seguidores por dia — a Meta só dá os últimos 30 dias. */
  novosSeguidores: number | null;
};

export type StoriesPainel = {
  total: number;
  views: number;
  alcance: number;
  respostas: number;
  interacoes: number;
  compartilhamentos: number;
  /** Primeiro story que a coleta guardou: antes disso não há números. */
  coletaDesde: string | null;
};

export type DirectPainel = {
  resumo: DirectMes;
  anterior: { recebidas: number; enviadas: number; conversas: number; pessoas: number; medianaMin: number | null } | null;
  /** O período começa antes da coleta contínua: só as 20 últimas mensagens de cada conversa. */
  parcial: boolean;
};

export type DadosPainel = {
  periodo: Periodo;
  anterior: Periodo;
  dias: number;
  granularidade: Granularidade;
  /** seguidoresHoje = no momento de `geradoEm`; conectadaEm = dia (aaaa-mm-dd) em que a conta entrou no gestor. */
  conta: { username: string; seguidoresHoje: number | null; conectadaEm: string | null };
  /** ISO do momento em que os números foram pedidos à Meta. */
  geradoEm: string;
  k: Record<ChaveKpi, Par>;
  formatoTop: string | null;
  serie: PontoSerie[];
  viewsPorTipo: { rotulo: string; valor: number }[];
  formatos: MediaPorGrupo[];
  diasSemana: MediaPorGrupo[];
  faixasHorario: MediaPorGrupo[];
  posts: PostPainel[];
  stories: StoriesPainel;
  audiencia: { idades: Fatia[]; generos: Fatia[]; cidades: Fatia[]; horarios: PontoHora[] };
  comunidade: (Comunidade & { postsLidos: number; postsNoPeriodo: number }) | null;
  direct: DirectPainel | null;
  leitura: string[];
  avisos: string[];
};

export type ResultadoPainel = { ok: true; dados: DadosPainel } | { ok: false; motivo: string; semConta?: boolean };

/* --------------------------------------------------------------- contas */

/** Variação percentual; null sem base para comparar. */
export function variacao(p: Par): number | null {
  if (p.atual === null || p.anterior === null || p.anterior === 0) return null;
  return ((p.atual - p.anterior) / Math.abs(p.anterior)) * 100;
}

const TIPOS_DE_VIEW: Record<string, string> = {
  POST: "Posts",
  REEL: "Reels",
  REELS: "Reels",
  STORY: "Stories",
  CAROUSEL_CONTAINER: "Carrosséis",
  AD: "Anúncios",
  IGTV: "Vídeos",
  LIVE: "Lives",
};

export const rotuloTipoDeView = (k: string) => TIPOS_DE_VIEW[k] ?? k.charAt(0) + k.slice(1).toLowerCase();

/* -------------------------------------------------------------- leitura */

const n = (v: number) => Math.round(v).toLocaleString("pt-BR");
const pct = (v: number, casas = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });

function mudou(p: Par, plural: boolean): string | null {
  const x = variacao(p);
  if (x === null) return null;
  if (Math.abs(x) < 3) return plural ? "ficaram estáveis" : "ficou estável";
  if (p.atual! / p.anterior! >= 10) return `${plural ? "foram multiplicadas" : "foi multiplicado"} por ${n(p.atual! / p.anterior!)}`;
  return `${x > 0 ? (plural ? "subiram" : "subiu") : plural ? "caíram" : "caiu"} ${pct(Math.abs(x))}%`;
}

/**
 * "O que os números dizem": uma frase por achado, a partir só dos números.
 * Contexto (campanha, evento, lançamento) fica com quem lê.
 */
export function lerOsNumeros(d: Omit<DadosPainel, "leitura">): string[] {
  const frases: string[] = [];
  const { k } = d;
  const base = `${d.dias} dias anteriores`;

  const v = mudou(k.visualizacoes, true);
  if (k.visualizacoes.atual !== null) {
    frases.push(
      `Foram ${n(k.visualizacoes.atual)} visualizações no período` +
        (v ? `; elas ${v} em relação aos ${base} (${n(k.visualizacoes.anterior!)}).` : "."),
    );
  }

  const seg = k.seguidoresFim.atual;
  if (k.alcance.atual) {
    const vezes = seg ? k.alcance.atual / seg : null;
    const a = mudou(k.alcance, false);
    frases.push(
      `O conteúdo alcançou ${n(k.alcance.atual)} contas` +
        (vezes && vezes >= 1.5 ? `, ${pct(vezes)} vezes a base de seguidores` : "") +
        (a ? `; o alcance ${a}.` : "."),
    );
  }

  if (k.taxaEngajamento.atual !== null) {
    const t = variacao(k.taxaEngajamento);
    frases.push(
      `A taxa de engajamento ficou em ${pct(k.taxaEngajamento.atual, 2)}% das contas alcançadas` +
        (t !== null && k.taxaEngajamento.anterior !== null
          ? ` (era ${pct(k.taxaEngajamento.anterior, 2)}% no período anterior).`
          : "."),
    );
  }

  if (k.saldo.atual !== null) {
    const s = k.saldo.atual;
    frases.push(
      s >= 0
        ? `A conta ganhou ${n(s)} seguidores no saldo (${n(k.ganhos.atual ?? 0)} novos, ${n(k.perdidos.atual ?? 0)} deixaram de seguir).`
        : `A conta perdeu ${n(-s)} seguidores no saldo (${n(k.ganhos.atual ?? 0)} novos, ${n(k.perdidos.atual ?? 0)} deixaram de seguir).`,
    );
  }

  const formatos = d.formatos.filter((f) => f.posts >= 2);
  if (formatos.length >= 2) {
    const [melhor, segundo] = [...formatos].sort((a, b) => b.interacoes - a.interacoes);
    if (segundo.interacoes > 0) {
      frases.push(
        `${melhor.rotulo} foi o formato mais forte: ${n(melhor.interacoes)} interações por post, ` +
          `${pct(melhor.interacoes / segundo.interacoes)}× o segundo colocado (${segundo.rotulo.toLowerCase()}).`,
      );
    }
  }

  const dia = [...d.diasSemana].filter((x) => x.posts >= 2).sort((a, b) => b.interacoes - a.interacoes)[0];
  const faixa = [...d.faixasHorario].filter((x) => x.posts >= 2).sort((a, b) => b.interacoes - a.interacoes)[0];
  if (dia && faixa) {
    const [parte, horas] = faixa.rotulo.split(" · ");
    const quando = { Madrugada: "de madrugada", Manhã: "de manhã", Tarde: "à tarde", Noite: "à noite" }[parte] ?? parte.toLowerCase();
    frases.push(
      `Os posts de ${dia.rotulo.toLowerCase()} e os publicados ${quando}${horas ? ` (${horas})` : ""} tiveram as melhores médias de interação.`,
    );
  }

  const top = [...d.posts].filter((p) => !p.repetido).sort((a, b) => b.views - a.views)[0];
  if (top && d.posts.length >= 2) {
    const legenda = top.legenda ? `“${top.legenda}”` : `um ${top.formato.toLowerCase()}`;
    frases.push(`O post mais visto foi ${legenda} (${diaMes(diaDe(top.data))}), com ${n(top.views)} visualizações.`);
  }

  if (d.direct && d.direct.resumo.recebidas > 0) {
    const r = d.direct.resumo;
    const tempo = r.respostas.medianaMin;
    frases.push(
      `No Direct chegaram ${n(r.recebidas)} mensagens de ${n(r.pessoas)} pessoas` +
        (tempo !== null ? `; metade das respostas saiu em até ${duracao(tempo)}.` : "."),
    );
  }

  return frases;
}
