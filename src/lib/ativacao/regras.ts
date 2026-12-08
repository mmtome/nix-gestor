/* ============================================================================
   Aba Ativação: as regras, sem banco e sem React (roda no servidor, no
   navegador e no `npm test`).

   Uma AÇÃO é uma ativação de marca num dia e num local (estande no rodeio,
   degustação no supermercado, calourada). Ela passa pela aprovação antes de
   ir a campo e recebe a equipe (ESCALA: uma promotora na ação). Cada
   promotora usa o app de campo por um link próprio: check-in com GPS, as 3
   fotos (montagem, ação, encerramento), público abordado, amostras, vendas,
   leads, aceitação e ocorrências.

   Dinheiro em centavos. Dia "aaaa-mm-dd" e hora "HH:MM" de Brasília
   (UTC−3, sem horário de verão desde 2019).
   ========================================================================== */

export const BRASILIA_MS = 3 * 3600_000;

/* -------------------------------------------------------------------------- */
/* Situações e aprovação                                                       */
/* -------------------------------------------------------------------------- */

export const SITUACOES = [
  "rascunho",
  "pendente",
  "ajuste",
  "reprovada",
  "aprovada",
  "realizada",
  "nao_realizada",
  "cancelada",
] as const;
export type Situacao = (typeof SITUACOES)[number];

export const NOME_SITUACAO: Record<Situacao, string> = {
  rascunho: "Rascunho",
  pendente: "Aguardando aprovação",
  ajuste: "Ajuste pedido",
  reprovada: "Reprovada",
  aprovada: "Aprovada",
  realizada: "Realizada",
  nao_realizada: "Não realizada",
  cancelada: "Cancelada",
};

/** Cores para o fundo escuro; sempre acompanhadas do nome (nunca só a cor). */
export const COR_SITUACAO: Record<Situacao | "andamento", string> = {
  rascunho: "#A093AB",
  pendente: "#FFAB00",
  ajuste: "#F2A36B",
  reprovada: "#FF6B6B",
  aprovada: "#B06BDB",
  andamento: "#5EC8E5",
  realizada: "#6FDCA5",
  nao_realizada: "#E0600A",
  cancelada: "#76697F",
};

export const ehSituacao = (s: string): s is Situacao => (SITUACOES as readonly string[]).includes(s);

export type Comando = "enviar" | "aprovar" | "reprovar" | "ajuste" | "realizar" | "nao_realizada" | "cancelar" | "reabrir" | "desfazer";

export const COMANDOS: Record<
  Comando,
  { de: Situacao[]; para: Situacao; rotulo: string; verbo: string; soAdmin?: boolean; pedeNota?: boolean }
> = {
  enviar: { de: ["rascunho", "ajuste"], para: "pendente", rotulo: "Enviar para aprovação", verbo: "Enviou para aprovação" },
  aprovar: { de: ["pendente"], para: "aprovada", rotulo: "Aprovar", verbo: "Aprovou", soAdmin: true },
  ajuste: { de: ["pendente"], para: "ajuste", rotulo: "Pedir ajuste", verbo: "Pediu ajuste", soAdmin: true, pedeNota: true },
  reprovar: { de: ["pendente"], para: "reprovada", rotulo: "Reprovar", verbo: "Reprovou", soAdmin: true, pedeNota: true },
  realizar: { de: ["aprovada", "nao_realizada"], para: "realizada", rotulo: "Marcar como realizada", verbo: "Marcou como realizada" },
  nao_realizada: { de: ["aprovada"], para: "nao_realizada", rotulo: "Não aconteceu", verbo: "Marcou como não realizada", pedeNota: true },
  cancelar: { de: ["rascunho", "pendente", "ajuste", "aprovada"], para: "cancelada", rotulo: "Cancelar ação", verbo: "Cancelou", pedeNota: true },
  reabrir: { de: ["reprovada", "cancelada"], para: "rascunho", rotulo: "Voltar para rascunho", verbo: "Reabriu como rascunho", soAdmin: true },
  desfazer: { de: ["realizada", "nao_realizada"], para: "aprovada", rotulo: "Voltar para aprovada", verbo: "Voltou para aprovada", soAdmin: true },
};

/** Comandos que a pessoa pode usar agora nesta ação. */
export function comandosPossiveis(s: Situacao, admin: boolean): Comando[] {
  return (Object.keys(COMANDOS) as Comando[]).filter((c) => COMANDOS[c].de.includes(s) && (admin || !COMANDOS[c].soAdmin));
}

/** Só ação aprovada vai a campo; realizada ainda aceita correção no app no mesmo dia. */
export const aceitaCampo = (s: Situacao) => s === "aprovada" || s === "realizada";

/** Ações que contam como "vão acontecer / aconteceram". */
export const PROGRAMADAS: Situacao[] = ["aprovada", "realizada", "nao_realizada"];

/* -------------------------------------------------------------------------- */
/* Formas (o que sai do banco já pronto para a tela)                           */
/* -------------------------------------------------------------------------- */

export const ETAPAS_FOTO = ["montagem", "acao", "encerramento"] as const;
export type EtapaFoto = (typeof ETAPAS_FOTO)[number];
export const NOME_ETAPA: Record<EtapaFoto, string> = { montagem: "Montagem", acao: "Ação", encerramento: "Encerramento" };

export const TIPOS_OCORRENCIA = [
  "Atraso",
  "Falta de material ou produto",
  "Sem energia ou espaço",
  "Local não autorizou",
  "Público abaixo do esperado",
  "Clima / chuva",
  "Problema com a equipe",
  "Outra",
] as const;

export const CATEGORIAS = {
  custo: ["Equipe de campo", "Materiais e brindes", "Estrutura e locação", "Transporte", "Alimentação", "Mídia e divulgação", "Impostos", "Outros"],
  retorno: ["Pago pela marca", "Patrocínio", "Vendas geradas", "Mídia espontânea", "Leads", "Outros"],
} as const;
export type TipoLancamento = keyof typeof CATEGORIAS;

export type Ref = { id: string; nome: string };

export type FotoTela = { id: string; etapa: EtapaFoto; url: string; em: string };

export type OcorrenciaTela = {
  id: string;
  tipo: string;
  texto: string;
  em: string;
  tratada: boolean;
  tratadaPor: string | null;
  resposta: string;
};

export type EscalaTela = {
  id: string;
  promotora: Ref;
  token: string;
  /** centavos */
  cache: number | null;
  checkin: string | null;
  checkinLat: number | null;
  checkinLng: number | null;
  checkinPrecisao: number | null;
  checkout: string | null;
  abordagens: number;
  amostras: number;
  vendas: number;
  leads: number;
  aceitacao: number | null;
  observacao: string;
  /** Última vez que abriu ou usou o app. */
  visto: string | null;
  /** Quando o cachê foi marcado como pago (null = a pagar). */
  cachePago: string | null;
  cachePagoPor: string | null;
  fotos: FotoTela[];
  ocorrencias: OcorrenciaTela[];
};

export type LancamentoTela = {
  id: string;
  tipo: TipoLancamento;
  categoria: string;
  /** centavos */
  valor: number;
  dia: string;
  documento: string;
  descricao: string;
  criadoPor: string | null;
};

export type AcaoTela = {
  id: string;
  titulo: string;
  evento: Ref | null;
  /** Projeto do gestor, pelo evento. */
  projeto: Ref | null;
  marca: Ref | null;
  local: string;
  cidade: string;
  uf: string;
  /** aaaa-mm-dd */
  dia: string;
  inicio: string | null;
  fim: string | null;
  lat: number | null;
  lng: number | null;
  situacao: Situacao;
  publicoEstimado: number | null;
  publicoReal: number | null;
  metaAbordagens: number | null;
  /** Investimento previsto (aprovado), centavos. */
  investimento: number | null;
  descricao: string;
  responsavel: Ref | null;
  criadoPor: string | null;
  exemplo: boolean;
  escalas: EscalaTela[];
  lancamentos: LancamentoTela[];
};

/* -------------------------------------------------------------------------- */
/* Datas e horas                                                               */
/* -------------------------------------------------------------------------- */

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export const hojeBR = (agora: Date = new Date()) => new Date(agora.getTime() - BRASILIA_MS).toISOString().slice(0, 10);
export const diaDe = (t: Date | string | number) => new Date(new Date(t).getTime() - BRASILIA_MS).toISOString().slice(0, 10);
export const horaDe = (t: Date | string | number) => new Date(new Date(t).getTime() - BRASILIA_MS).toISOString().slice(11, 16);

export function diaValido(dia: string): boolean {
  if (!DIA.test(dia)) return false;
  const d = new Date(`${dia}T15:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia;
}
export const horaValida = (h: string) => HORA.test(h);

/** Dia ao meio-dia de Brasília (15h UTC), para gravar. */
export function paraData(dia: string): Date {
  if (!diaValido(dia)) throw new Error(`Data inválida: ${dia}`);
  return new Date(`${dia}T15:00:00Z`);
}

export function somarDias(dia: string, n: number): string {
  return new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

export const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** Instante de "dia HH:MM" em Brasília. */
export const instante = (dia: string, hora: string) => Date.parse(`${dia}T${hora}:00Z`) + BRASILIA_MS;

/** "03/12/2026"; curto = "03/12". */
export function mostrarDia(dia: string | null, curto = false): string {
  if (!dia) return "—";
  const [a, m, d] = dia.split("-");
  return curto ? `${d}/${m}` : `${d}/${m}/${a}`;
}

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const diaDaSemana = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay();
export const nomeDiaDaSemana = (dia: string) => SEMANA[diaDaSemana(dia)];

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (mes: number) => MESES[mes - 1] ?? "";

/** "08:00–17:00", "a partir de 08:00" ou "". */
export function horario(inicio: string | null, fim: string | null): string {
  if (inicio && fim) return `${inicio}–${fim}`;
  if (inicio) return `a partir de ${inicio}`;
  return "";
}

/* -------------------------------------------------------------------------- */
/* Período                                                                     */
/* -------------------------------------------------------------------------- */

export type Periodo = { de: string; ate: string };

export const PRESETS_ATIV = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "7d", rotulo: "7 dias" },
  { id: "mes", rotulo: "Este mês" },
  { id: "mes-passado", rotulo: "Mês passado" },
  { id: "30d", rotulo: "30 dias" },
  { id: "prox30", rotulo: "Próximos 30 dias" },
  { id: "ano", rotulo: "Este ano" },
] as const;
export type PresetAtiv = (typeof PRESETS_ATIV)[number]["id"];

export function periodoDoPreset(id: PresetAtiv, hoje: string): Periodo {
  const [a, m] = hoje.split("-").map(Number);
  const mm = (n: number) => String(n).padStart(2, "0");
  const ultimo = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  switch (id) {
    case "hoje":
      return { de: hoje, ate: hoje };
    case "7d":
      return { de: somarDias(hoje, -6), ate: hoje };
    case "mes":
      return { de: `${a}-${mm(m)}-01`, ate: `${a}-${mm(m)}-${mm(ultimo(a, m))}` };
    case "mes-passado": {
      const [pa, pm] = m === 1 ? [a - 1, 12] : [a, m - 1];
      return { de: `${pa}-${mm(pm)}-01`, ate: `${pa}-${mm(pm)}-${mm(ultimo(pa, pm))}` };
    }
    case "30d":
      return { de: somarDias(hoje, -29), ate: hoje };
    case "prox30":
      return { de: hoje, ate: somarDias(hoje, 29) };
    case "ano":
      return { de: `${a}-01-01`, ate: `${a}-12-31` };
  }
}

export function presetDoPeriodo(p: Periodo, hoje: string): PresetAtiv | null {
  return PRESETS_ATIV.find((x) => {
    const q = periodoDoPreset(x.id, hoje);
    return q.de === p.de && q.ate === p.ate;
  })?.id ?? null;
}

export const MAXIMO_DIAS = 400;

/** Período da URL consertado (aceita futuro: a agenda olha para a frente). Padrão: este mês. */
export function lerPeriodoAtiv(de: unknown, ate: unknown, hoje: string, padrao: PresetAtiv = "mes"): Periodo {
  const ok = (s: unknown): s is string => typeof s === "string" && diaValido(s);
  if (!ok(de) || !ok(ate)) return periodoDoPreset(padrao, hoje);
  const p = de <= ate ? { de, ate } : { de: ate, ate: de };
  if (diasEntre(p.de, p.ate) + 1 > MAXIMO_DIAS) return { de: somarDias(p.ate, -(MAXIMO_DIAS - 1)), ate: p.ate };
  return p;
}

export function periodoPorExtenso(p: Periodo): string {
  const [a1, m1, d1] = p.de.split("-").map(Number);
  const [a2, m2, d2] = p.ate.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a2, m2, 0)).getUTCDate();
  if (a1 === a2 && m1 === m2 && d1 === 1 && d2 === ultimo) return `${nomeDoMes(m1)} de ${a1}`;
  return `${mostrarDia(p.de)} a ${mostrarDia(p.ate)}`;
}

/* -------------------------------------------------------------------------- */
/* Dinheiro e números                                                          */
/* -------------------------------------------------------------------------- */

const PT = "pt-BR";
export const reais = (centavos: number | null | undefined, semCentavos = false) =>
  centavos === null || centavos === undefined
    ? "—"
    : (centavos / 100).toLocaleString(PT, {
        style: "currency",
        currency: "BRL",
        minimumFractionDigits: semCentavos ? 0 : 2,
        maximumFractionDigits: semCentavos ? 0 : 2,
      });

/** "R$ 1.234,56", "1234.56", "1.234" → centavos. Vazio → null. Inválido → NaN. */
export function lerReais(texto: string): number | null {
  let t = texto.replace(/R\$|\s/g, "").trim();
  if (!t) return null;
  const negativo = t.startsWith("-");
  t = t.replace(/^-/, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return Number.NaN;
  const v = Math.round(Number(t) * 100);
  return negativo ? -v : v;
}

export const inteiro = (n: number) => Math.round(n).toLocaleString(PT);
export const pct = (v: number | null, casas = 1) =>
  v === null || !Number.isFinite(v) ? "—" : `${v.toLocaleString(PT, { maximumFractionDigits: casas, minimumFractionDigits: 0 })}%`;
export const decimal = (v: number | null, casas = 1) =>
  v === null || !Number.isFinite(v) ? "—" : v.toLocaleString(PT, { maximumFractionDigits: casas, minimumFractionDigits: casas });

/* -------------------------------------------------------------------------- */
/* Dados de pagamento da equipe                                                */
/* -------------------------------------------------------------------------- */

export const TIPOS_PIX = ["cpf", "cnpj", "celular", "email", "aleatoria"] as const;
export type TipoPix = (typeof TIPOS_PIX)[number];
export const NOME_TIPO_PIX: Record<TipoPix, string> = { cpf: "CPF", cnpj: "CNPJ", celular: "Celular", email: "E-mail", aleatoria: "Chave aleatória" };
export const ehTipoPix = (t: string): t is TipoPix => (TIPOS_PIX as readonly string[]).includes(t);

/** Como pagar a pessoa. Só vai para a tela de administradores. */
export type Pagamento = {
  pixTipo: TipoPix | "";
  pixChave: string;
  titular: string;
  documento: string;
  banco: string;
  agencia: string;
  conta: string;
  atualizadoEm: string | null;
  atualizadoPor: string | null;
};

const soDigitos = (t: string) => t.replace(/\D/g, "");

export function cpfValido(texto: string): boolean {
  const d = soDigitos(texto);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (const n of [9, 10]) {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(d[n])) return false;
  }
  return true;
}

/** CNPJ numérico ou o alfanumérico (Receita, a partir de jul/2026): 12 letras/números + 2 dígitos. */
export function cnpjValido(texto: string): boolean {
  const c = texto.toUpperCase().replace(/[\s./-]/g, "");
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const valor = (i: number) => c.charCodeAt(i) - 48;
  for (const n of [12, 13]) {
    let s = 0;
    for (let i = 0; i < n; i++) s += valor(i) * (((n - 1 - i) % 8) + 2);
    const r = s % 11;
    if ((r < 2 ? 0 : 11 - r) !== valor(n)) return false;
  }
  return true;
}

/** Confere a chave Pix pelo tipo. Devolve o erro em português, ou null se estiver certa. */
export function erroNaChavePix(tipo: TipoPix, chave: string): string | null {
  const c = chave.trim();
  switch (tipo) {
    case "cpf":
      return cpfValido(c) ? null : "A chave Pix não é um CPF válido. Confira os números.";
    case "cnpj":
      return cnpjValido(c) ? null : "A chave Pix não é um CNPJ válido. Confira os números.";
    case "celular": {
      const d = soDigitos(c);
      return d.length === 11 || (d.length === 13 && d.startsWith("55")) ? null : "Chave Pix de celular: DDD + 9 dígitos, como (34) 99999-9999.";
    }
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) ? null : "A chave Pix não é um e-mail válido.";
    case "aleatoria":
      return /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(c) ? null : "Chave aleatória: 32 letras e números, com ou sem traços.";
  }
}

/** "Pix CPF · 123.456.789-09", "Banco do Brasil · ag. 1234 · c/c 5678-9" ou null (nada cadastrado). */
export function resumoPagamento(p: Pick<Pagamento, "pixTipo" | "pixChave" | "banco" | "agencia" | "conta"> | null | undefined): string | null {
  if (!p) return null;
  if (p.pixChave) return `Pix ${p.pixTipo ? NOME_TIPO_PIX[p.pixTipo] : ""} · ${p.pixChave}`.replace("  ", " ");
  const conta = [p.banco, p.agencia && `ag. ${p.agencia}`, p.conta && `conta ${p.conta}`].filter(Boolean).join(" · ");
  return conta || null;
}

/** Divisão que devolve null quando não há base. */
export const razao = (a: number, b: number) => (b > 0 ? a / b : null);
export const porcentagem = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);

/** "-19.7472, -47.9381" (copiado do Google Maps) → coordenadas. */
export function lerCoordenadas(texto: string): { lat: number; lng: number } | null {
  const m = texto.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** Distância em metros (haversine). */
export function distanciaMetros(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const distanciaPorExtenso = (m: number) =>
  m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString(PT, { maximumFractionDigits: 1 })} km`;

/* -------------------------------------------------------------------------- */
/* Regras de campo                                                             */
/* -------------------------------------------------------------------------- */

/** Check-in até 10 min depois do início conta como pontual. */
export const TOLERANCIA_PONTUAL_MIN = 10;
/** Sem check-in 60 min depois do início: a promotora está atrasada. */
export const TOLERANCIA_ATRASO_MIN = 60;
/** Check-in mais longe que isso do local (com a imprecisão do GPS a favor) vira pendência. */
export const DISTANCIA_MAXIMA_M = 300;
/** Turno de mais de 16 h é esquecimento: não entra nas horas. */
const TURNO_MAXIMO_H = 16;

export function pontual(acao: Pick<AcaoTela, "dia" | "inicio">, e: Pick<EscalaTela, "checkin">): boolean | null {
  if (!acao.inicio || !e.checkin) return null;
  return Date.parse(e.checkin) <= instante(acao.dia, acao.inicio) + TOLERANCIA_PONTUAL_MIN * 60_000;
}

/** Horas entre check-in e check-out (null se não fechou ou passou do razoável). */
export function horasEmAcao(e: Pick<EscalaTela, "checkin" | "checkout">): number | null {
  if (!e.checkin || !e.checkout) return null;
  const h = (Date.parse(e.checkout) - Date.parse(e.checkin)) / 3600_000;
  return h > 0 && h <= TURNO_MAXIMO_H ? h : null;
}

/** Distância do check-in até o local; null sem as duas posições. */
export function distanciaDoCheckin(acao: Pick<AcaoTela, "lat" | "lng">, e: Pick<EscalaTela, "checkinLat" | "checkinLng">): number | null {
  if (acao.lat === null || acao.lng === null || e.checkinLat === null || e.checkinLng === null) return null;
  return distanciaMetros({ lat: acao.lat, lng: acao.lng }, { lat: e.checkinLat, lng: e.checkinLng });
}

export function checkinLonge(acao: Pick<AcaoTela, "lat" | "lng">, e: Pick<EscalaTela, "checkinLat" | "checkinLng" | "checkinPrecisao">): boolean {
  const d = distanciaDoCheckin(acao, e);
  if (d === null) return false;
  return d > DISTANCIA_MAXIMA_M + Math.min(e.checkinPrecisao ?? 0, 200);
}

/** Etapas com pelo menos uma foto. */
export const etapasComFoto = (fotos: Pick<FotoTela, "etapa">[]) => new Set(fotos.map((f) => f.etapa));
export const fotosCompletas = (fotos: Pick<FotoTela, "etapa">[]) => etapasComFoto(fotos).size === ETAPAS_FOTO.length;
export const fotosDaAcao = (a: Pick<AcaoTela, "escalas">) => a.escalas.flatMap((e) => e.fotos);

/** Fase do turno da promotora. */
export function faseDaEscala(e: Pick<EscalaTela, "checkin" | "checkout">): "aguardando" | "em_acao" | "encerrada" {
  if (!e.checkin) return "aguardando";
  return e.checkout ? "encerrada" : "em_acao";
}

/** Situação mostrada: aprovada com alguém em ação vira "Em andamento". */
export function situacaoExibida(a: Pick<AcaoTela, "situacao" | "escalas">): { chave: Situacao | "andamento"; nome: string; cor: string } {
  if (a.situacao === "aprovada" && a.escalas.some((e) => e.checkin && !e.checkout)) {
    return { chave: "andamento", nome: "Em andamento", cor: COR_SITUACAO.andamento };
  }
  return { chave: a.situacao, nome: NOME_SITUACAO[a.situacao], cor: COR_SITUACAO[a.situacao] };
}

/* -------------------------------------------------------------------------- */
/* Dinheiro da ação                                                            */
/* -------------------------------------------------------------------------- */

export type Financeiro = {
  previsto: number;
  /** Custos lançados + cachês de quem trabalhou (fez check-in). */
  gasto: number;
  cachesAutomaticos: number;
  retorno: number;
  resultado: number;
  /** (retorno − gasto) ÷ gasto, em %. */
  roi: number | null;
  /** gasto − previsto (positivo = acima do orçamento). */
  variacao: number | null;
};

export function financeiroDaAcao(a: Pick<AcaoTela, "investimento" | "lancamentos" | "escalas">): Financeiro {
  const custos = a.lancamentos.filter((l) => l.tipo === "custo").reduce((s, l) => s + l.valor, 0);
  const retorno = a.lancamentos.filter((l) => l.tipo === "retorno").reduce((s, l) => s + l.valor, 0);
  const cachesAutomaticos = a.escalas.filter((e) => e.checkin).reduce((s, e) => s + (e.cache ?? 0), 0);
  const gasto = custos + cachesAutomaticos;
  const previsto = a.investimento ?? 0;
  return {
    previsto,
    gasto,
    cachesAutomaticos,
    retorno,
    resultado: retorno - gasto,
    roi: gasto > 0 ? ((retorno - gasto) / gasto) * 100 : null,
    variacao: a.investimento !== null ? gasto - a.investimento : null,
  };
}

export function somarFinanceiro(lista: Financeiro[]): Financeiro {
  const t = lista.reduce(
    (s, f) => ({
      previsto: s.previsto + f.previsto,
      gasto: s.gasto + f.gasto,
      cachesAutomaticos: s.cachesAutomaticos + f.cachesAutomaticos,
      retorno: s.retorno + f.retorno,
    }),
    { previsto: 0, gasto: 0, cachesAutomaticos: 0, retorno: 0 },
  );
  return {
    ...t,
    resultado: t.retorno - t.gasto,
    roi: t.gasto > 0 ? ((t.retorno - t.gasto) / t.gasto) * 100 : null,
    variacao: t.previsto > 0 ? t.gasto - t.previsto : null,
  };
}

/* -------------------------------------------------------------------------- */
/* Resultado de campo                                                          */
/* -------------------------------------------------------------------------- */

export type Resultado = {
  abordagens: number;
  amostras: number;
  vendas: number;
  leads: number;
  /** vendas ÷ abordagens, em %. */
  conversao: number | null;
  /** Média da aceitação (1 a 5) das promotoras que deram nota. */
  aceitacao: number | null;
};

export function resultadoDe(escalas: EscalaTela[]): Resultado {
  const r = escalas.reduce(
    (s, e) => ({
      abordagens: s.abordagens + e.abordagens,
      amostras: s.amostras + e.amostras,
      vendas: s.vendas + e.vendas,
      leads: s.leads + e.leads,
    }),
    { abordagens: 0, amostras: 0, vendas: 0, leads: 0 },
  );
  const notas = escalas.map((e) => e.aceitacao).filter((n): n is number => n !== null);
  return {
    ...r,
    conversao: porcentagem(r.vendas, r.abordagens),
    aceitacao: notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null,
  };
}

export function nomeAceitacao(n: number | null): string {
  if (n === null) return "—";
  if (n >= 4.5) return "Ótima";
  if (n >= 3.5) return "Muito boa";
  if (n >= 2.5) return "Boa";
  if (n >= 1.5) return "Fraca";
  return "Ruim";
}

/* -------------------------------------------------------------------------- */
/* Pendências                                                                  */
/* -------------------------------------------------------------------------- */

export type Pendencia = {
  chave: string;
  /** 1 = mais urgente. */
  prioridade: 1 | 2 | 3;
  tipo: string;
  titulo: string;
  detalhe: string;
  acaoId: string;
  acaoTitulo: string;
  dia: string;
  ocorrenciaId?: string;
};

export const TIPOS_PENDENCIA = [
  "Atrasada sem check-in",
  "Aguardando aprovação",
  "Ajuste pedido",
  "Sem equipe escalada",
  "Ocorrência em aberto",
  "Turno esquecido aberto",
  "Sem fechar a situação",
  "Fotos incompletas",
  "Check-in longe do local",
] as const;

/**
 * O que precisa de alguém agora. Olha as ações de até 30 dias atrás (as mais
 * antigas já foram tratadas ou esquecidas de vez) e as dos próximos 7 dias.
 */
export function pendencias(acoes: AcaoTela[], agora: Date = new Date()): Pendencia[] {
  const hoje = hojeBR(agora);
  const t = agora.getTime();
  const lista: Pendencia[] = [];
  const add = (a: AcaoTela, p: Omit<Pendencia, "acaoId" | "acaoTitulo" | "dia" | "chave">, sufixo = "") =>
    lista.push({ ...p, chave: `${a.id}:${p.tipo}${sufixo}`, acaoId: a.id, acaoTitulo: a.titulo, dia: a.dia });

  for (const a of acoes) {
    const passada = a.dia < hoje;
    const distancia = diasEntre(hoje, a.dia);
    if (distancia < -30) continue;

    if (a.situacao === "pendente") {
      add(a, {
        prioridade: distancia <= 7 ? 1 : 2,
        tipo: "Aguardando aprovação",
        titulo: "Aprovar ou pedir ajuste",
        detalhe: passada ? `A data já passou (${-distancia} dia(s)).` : distancia === 0 ? "A ação é hoje." : `Faltam ${distancia} dia(s).`,
      });
    }
    if (a.situacao === "ajuste") {
      add(a, { prioridade: 2, tipo: "Ajuste pedido", titulo: "Corrigir e reenviar", detalhe: "O aprovador pediu ajuste nesta ação." });
    }
    if (a.situacao === "aprovada" && !a.escalas.length && distancia >= 0 && distancia <= 7) {
      add(a, {
        prioridade: distancia <= 1 ? 1 : 2,
        tipo: "Sem equipe escalada",
        titulo: "Escalar a equipe",
        detalhe: distancia === 0 ? "A ação é hoje e ninguém foi escalado." : `Faltam ${distancia} dia(s) e ninguém foi escalado.`,
      });
    }
    if (a.situacao === "aprovada" && a.inicio && a.dia <= hoje) {
      const limite = instante(a.dia, a.inicio) + TOLERANCIA_ATRASO_MIN * 60_000;
      if (t > limite) {
        const faltando = a.escalas.filter((e) => !e.checkin);
        if (faltando.length && a.dia === hoje) {
          add(a, {
            prioridade: 1,
            tipo: "Atrasada sem check-in",
            titulo: `${faltando.map((e) => e.promotora.nome.split(" ")[0]).join(", ")} sem check-in`,
            detalhe: `Começava às ${a.inicio}; passou mais de ${TOLERANCIA_ATRASO_MIN} min sem check-in.`,
          });
        }
      }
    }
    if (a.situacao === "aprovada" && passada) {
      add(a, {
        prioridade: 3,
        tipo: "Sem fechar a situação",
        titulo: "Marcar como realizada ou não realizada",
        detalhe: `Era em ${mostrarDia(a.dia)} e continua como aprovada.`,
      });
    }
    for (const e of a.escalas) {
      if (e.checkin && !e.checkout && t - Date.parse(e.checkin) > 14 * 3600_000) {
        add(
          a,
          {
            prioridade: 2,
            tipo: "Turno esquecido aberto",
            titulo: `${e.promotora.nome} não encerrou`,
            detalhe: `Check-in em ${mostrarDia(diaDe(e.checkin), true)} às ${horaDe(e.checkin)} e sem check-out.`,
          },
          `:${e.id}`,
        );
      }
      if (e.checkin && checkinLonge(a, e)) {
        add(
          a,
          {
            prioridade: 3,
            tipo: "Check-in longe do local",
            titulo: `${e.promotora.nome}: check-in a ${distanciaPorExtenso(distanciaDoCheckin(a, e) ?? 0)}`,
            detalhe: `Aceito até ${DISTANCIA_MAXIMA_M} m do local${e.checkinPrecisao ? ` (precisão do GPS ${Math.round(e.checkinPrecisao)} m)` : ""}.`,
          },
          `:${e.id}`,
        );
      }
      for (const o of e.ocorrencias) {
        if (o.tratada) continue;
        lista.push({
          chave: `${a.id}:oc:${o.id}`,
          prioridade: 2,
          tipo: "Ocorrência em aberto",
          titulo: `${o.tipo} · ${e.promotora.nome}`,
          detalhe: o.texto ? `“${o.texto}”` : "Sem descrição.",
          acaoId: a.id,
          acaoTitulo: a.titulo,
          dia: a.dia,
          ocorrenciaId: o.id,
        });
      }
    }
    if (a.situacao === "realizada" && a.escalas.length && !fotosCompletas(fotosDaAcao(a))) {
      const tem = etapasComFoto(fotosDaAcao(a));
      const faltam = ETAPAS_FOTO.filter((x) => !tem.has(x)).map((x) => NOME_ETAPA[x].toLowerCase());
      add(a, { prioridade: 3, tipo: "Fotos incompletas", titulo: `Falta foto de ${faltam.join(", ")}`, detalhe: "O relatório para a marca sai sem essas fotos." });
    }
  }
  return lista.sort((x, y) => x.prioridade - y.prioridade || x.dia.localeCompare(y.dia) || x.titulo.localeCompare(y.titulo, PT));
}

/* -------------------------------------------------------------------------- */
/* Painel                                                                      */
/* -------------------------------------------------------------------------- */

export type LinhaGrupo = {
  nome: string;
  acoes: number;
  realizadas: number;
  publico: number;
  abordagens: number;
  amostras: number;
  vendas: number;
  conversao: number | null;
  aceitacao: number | null;
  gasto: number;
  retorno: number;
  roi: number | null;
};

export type LinhaPromotora = {
  id: string;
  nome: string;
  escaladas: number;
  presentes: number;
  horas: number;
  /** % dos check-ins até 10 min do início. */
  pontualidade: number | null;
  abordagens: number;
  vendas: number;
  conversao: number | null;
  aceitacao: number | null;
  /** % dos turnos com as 3 fotos. */
  fotos: number | null;
  /** 0 a 100: presença 40, pontualidade 30, fotos completas 30. */
  nota: number;
};

export type PontoDia = { rotulo: string; titulo: string; realizadas: number; abordagens: number };

export type DadosPainelAtiv = {
  periodo: Periodo;
  hoje: string;
  total: number;
  porSituacao: { situacao: Situacao; n: number }[];
  /** Aprovadas, realizadas e não realizadas: as que iam a campo. */
  programadas: number;
  realizadas: number;
  /** Programadas cujo dia já chegou (base da taxa de realização). */
  jaPassaram: number;
  taxaRealizacao: number | null;
  canceladas: number;
  naoRealizadas: number;
  taxaPerda: number | null;
  pontualidade: number | null;
  horas: number;
  equipe: number;
  publicoReal: number;
  publicoEstimado: number;
  resultado: Resultado;
  fotosCompletas: number | null;
  ocorrencias: { tipo: string; n: number }[];
  financeiro: Financeiro;
  custoPorAbordagem: number | null;
  serie: PontoDia[];
  granularidade: Granularidade;
  porMarca: LinhaGrupo[];
  porEvento: LinhaGrupo[];
  porCidade: LinhaGrupo[];
  promotoras: LinhaPromotora[];
  diasDaSemana: { dia: string; realizadas: number; abordagens: number }[];
  aprovacoes: number;
};

/** Quem entrou no recorte do painel: a ação cujo dia está no período. */
export const noPeriodo = (a: Pick<AcaoTela, "dia">, p: Periodo) => a.dia >= p.de && a.dia <= p.ate;

function agrupar(acoes: AcaoTela[], chave: (a: AcaoTela) => string | null): LinhaGrupo[] {
  const grupos = new Map<string, AcaoTela[]>();
  for (const a of acoes) {
    const k = chave(a);
    if (!k) continue;
    grupos.set(k, [...(grupos.get(k) ?? []), a]);
  }
  return [...grupos.entries()]
    .map(([nome, lista]) => {
      const feitas = lista.filter((a) => a.situacao === "realizada");
      const r = resultadoDe(feitas.flatMap((a) => a.escalas));
      const f = somarFinanceiro(lista.map(financeiroDaAcao));
      return {
        nome,
        acoes: lista.length,
        realizadas: feitas.length,
        publico: feitas.reduce((s, a) => s + (a.publicoReal ?? 0), 0),
        abordagens: r.abordagens,
        amostras: r.amostras,
        vendas: r.vendas,
        conversao: r.conversao,
        aceitacao: r.aceitacao,
        gasto: f.gasto,
        retorno: f.retorno,
        roi: f.roi,
      };
    })
    .sort((a, b) => b.realizadas - a.realizadas || b.abordagens - a.abordagens || a.nome.localeCompare(b.nome, PT));
}

export function rankingPromotoras(acoes: AcaoTela[], hoje: string): LinhaPromotora[] {
  const m = new Map<string, { nome: string; escalas: { a: AcaoTela; e: EscalaTela }[] }>();
  for (const a of acoes) {
    if (!PROGRAMADAS.includes(a.situacao) || a.dia > hoje) continue;
    for (const e of a.escalas) {
      const atual = m.get(e.promotora.id) ?? { nome: e.promotora.nome, escalas: [] };
      atual.escalas.push({ a, e });
      m.set(e.promotora.id, atual);
    }
  }
  return [...m.entries()]
    .map(([id, { nome, escalas }]) => {
      const presentes = escalas.filter(({ e }) => e.checkin);
      const comHora = presentes.map(({ a, e }) => pontual(a, e)).filter((x): x is boolean => x !== null);
      const r = resultadoDe(presentes.map(({ e }) => e));
      const completas = presentes.filter(({ e }) => fotosCompletas(e.fotos)).length;
      const fPres = escalas.length ? presentes.length / escalas.length : 0;
      const fPont = comHora.length ? comHora.filter(Boolean).length / comHora.length : presentes.length ? 1 : 0;
      const fFotos = presentes.length ? completas / presentes.length : 0;
      return {
        id,
        nome,
        escaladas: escalas.length,
        presentes: presentes.length,
        horas: presentes.reduce((s, { e }) => s + (horasEmAcao(e) ?? 0), 0),
        pontualidade: comHora.length ? (comHora.filter(Boolean).length / comHora.length) * 100 : null,
        abordagens: r.abordagens,
        vendas: r.vendas,
        conversao: r.conversao,
        aceitacao: r.aceitacao,
        fotos: presentes.length ? (completas / presentes.length) * 100 : null,
        nota: Math.round(40 * fPres + 30 * fPont + 30 * fFotos),
      };
    })
    .sort((a, b) => b.nota - a.nota || b.abordagens - a.abordagens || a.nome.localeCompare(b.nome, PT));
}

export type Faixa = { de: string; ate: string; rotulo: string; titulo: string };
export type Granularidade = "dia" | "semana" | "mes";

/** Fatias do período para os gráficos: dia até 62 dias, semana até 190, depois mês. */
export function faixasDoPeriodo(p: Periodo): { faixas: Faixa[]; granularidade: Granularidade } {
  const dias = diasEntre(p.de, p.ate) + 1;
  const granularidade: Granularidade = dias <= 62 ? "dia" : dias <= 190 ? "semana" : "mes";
  const faixas: Faixa[] = [];
  if (granularidade === "dia") {
    for (let d = p.de; d <= p.ate; d = somarDias(d, 1)) faixas.push({ de: d, ate: d, rotulo: mostrarDia(d, true), titulo: `${nomeDiaDaSemana(d)}, ${mostrarDia(d)}` });
  } else if (granularidade === "semana") {
    // Semana de segunda a domingo; a primeira e a última podem vir cortadas pelo período.
    let d = p.de;
    while (d <= p.ate) {
      const dom = somarDias(d, (7 - diaDaSemana(d)) % 7);
      const ate = dom < p.ate ? dom : p.ate;
      faixas.push({ de: d, ate, rotulo: mostrarDia(d, true), titulo: `${mostrarDia(d)} a ${mostrarDia(ate)}` });
      d = somarDias(ate, 1);
    }
  } else {
    let d = p.de;
    while (d <= p.ate) {
      const [a, m] = d.split("-").map(Number);
      const fimMes = `${a}-${String(m).padStart(2, "0")}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
      const ate = fimMes < p.ate ? fimMes : p.ate;
      faixas.push({ de: d, ate, rotulo: `${nomeDoMes(m).slice(0, 3)}/${String(a).slice(2)}`, titulo: `${nomeDoMes(m)} de ${a}` });
      d = somarDias(ate, 1);
    }
  }
  return { faixas, granularidade };
}

function serieDoPeriodo(p: Periodo, realizadas: AcaoTela[]): { serie: PontoDia[]; granularidade: Granularidade } {
  const { faixas, granularidade } = faixasDoPeriodo(p);
  const serie = faixas.map((f) => {
    const dentro = realizadas.filter((a) => a.dia >= f.de && a.dia <= f.ate);
    return {
      rotulo: f.rotulo,
      titulo: f.titulo,
      realizadas: dentro.length,
      abordagens: dentro.reduce((s, a) => s + a.escalas.reduce((t, e) => t + e.abordagens, 0), 0),
    };
  });
  return { serie, granularidade };
}

export function montarPainelAtiv(todas: AcaoTela[], periodo: Periodo, agora: Date = new Date()): DadosPainelAtiv {
  const hoje = hojeBR(agora);
  const acoes = todas.filter((a) => noPeriodo(a, periodo));
  const conta = (s: Situacao) => acoes.filter((a) => a.situacao === s).length;
  const programadas = acoes.filter((a) => PROGRAMADAS.includes(a.situacao));
  const realizadas = acoes.filter((a) => a.situacao === "realizada");
  const jaPassaram = programadas.filter((a) => a.situacao !== "aprovada" || a.dia < hoje).length;
  const canceladas = conta("cancelada");
  const naoRealizadas = conta("nao_realizada");

  const escalasFeitas = programadas.flatMap((a) => a.escalas.map((e) => ({ a, e }))).filter(({ e }) => e.checkin);
  const pontuais = escalasFeitas.map(({ a, e }) => pontual(a, e)).filter((x): x is boolean => x !== null);
  const ocorr = new Map<string, number>();
  for (const { e } of escalasFeitas) for (const o of e.ocorrencias) ocorr.set(o.tipo, (ocorr.get(o.tipo) ?? 0) + 1);

  const comEquipe = realizadas.filter((a) => a.escalas.length);
  const financeiro = somarFinanceiro(acoes.filter((a) => a.situacao !== "reprovada").map(financeiroDaAcao));
  const resultado = resultadoDe(escalasFeitas.map(({ e }) => e));
  const { serie, granularidade } = serieDoPeriodo(periodo, realizadas);

  const semana = DIAS_CURTOS.map((dia, i) => {
    const doDia = realizadas.filter((a) => diaDaSemana(a.dia) === i);
    return { dia, realizadas: doDia.length, abordagens: doDia.reduce((s, a) => s + a.escalas.reduce((t, e) => t + e.abordagens, 0), 0) };
  });

  return {
    periodo,
    hoje,
    total: acoes.length,
    porSituacao: SITUACOES.map((s) => ({ situacao: s, n: conta(s) })).filter((x) => x.n > 0),
    programadas: programadas.length,
    realizadas: realizadas.length,
    jaPassaram,
    taxaRealizacao: porcentagem(realizadas.length, jaPassaram),
    canceladas,
    naoRealizadas,
    taxaPerda: porcentagem(canceladas + naoRealizadas, programadas.length + canceladas),
    pontualidade: pontuais.length ? (pontuais.filter(Boolean).length / pontuais.length) * 100 : null,
    horas: escalasFeitas.reduce((s, { e }) => s + (horasEmAcao(e) ?? 0), 0),
    equipe: new Set(escalasFeitas.map(({ e }) => e.promotora.id)).size,
    publicoReal: realizadas.reduce((s, a) => s + (a.publicoReal ?? 0), 0),
    publicoEstimado: realizadas.reduce((s, a) => s + (a.publicoEstimado ?? 0), 0),
    resultado,
    fotosCompletas: comEquipe.length ? (comEquipe.filter((a) => fotosCompletas(fotosDaAcao(a))).length / comEquipe.length) * 100 : null,
    ocorrencias: [...ocorr.entries()].map(([tipo, n]) => ({ tipo, n })).sort((a, b) => b.n - a.n),
    financeiro,
    custoPorAbordagem: resultado.abordagens > 0 && financeiro.gasto > 0 ? financeiro.gasto / resultado.abordagens : null,
    serie,
    granularidade,
    porMarca: agrupar(acoes.filter((a) => a.situacao !== "reprovada"), (a) => a.marca?.nome ?? null),
    porEvento: agrupar(acoes.filter((a) => a.situacao !== "reprovada"), (a) => a.evento?.nome ?? null),
    porCidade: agrupar(acoes.filter((a) => a.situacao !== "reprovada"), (a) => (a.cidade ? `${tituloCidade(a.cidade)}${a.uf ? `/${a.uf.toUpperCase()}` : ""}` : null)),
    promotoras: rankingPromotoras(acoes, hoje),
    diasDaSemana: semana,
    aprovacoes: conta("pendente"),
  };
}

/* -------------------------------------------------------------------------- */
/* Busca                                                                       */
/* -------------------------------------------------------------------------- */

export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** "UBERABA" e "uberaba" viram "Uberaba" (preposições ficam minúsculas). */
export function tituloCidade(cidade: string): string {
  return cidade
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((p, i) => (i > 0 && /^(de|da|do|das|dos|e)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}
