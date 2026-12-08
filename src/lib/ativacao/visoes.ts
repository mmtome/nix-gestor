import {
  COR_SITUACAO,
  DIAS_CURTOS,
  ETAPAS_FOTO,
  NOME_SITUACAO,
  PROGRAMADAS,
  TOLERANCIA_ATRASO_MIN,
  checkinLonge,
  diaDaSemana,
  distanciaDoCheckin,
  etapasComFoto,
  faixasDoPeriodo,
  financeiroDaAcao,
  fotosCompletas,
  hojeBR,
  horaDe,
  horasEmAcao,
  instante,
  montarPainelAtiv,
  normalizar,
  pontual,
  porcentagem,
  rankingPromotoras,
  razao,
  resultadoDe,
  situacaoExibida,
  somarFinanceiro,
  tituloCidade,
  type AcaoTela,
  type DadosPainelAtiv,
  type EscalaTela,
  type EtapaFoto,
  type Financeiro,
  type Granularidade,
  type LinhaPromotora,
  type Periodo,
  type Ref,
  type Resultado,
} from "./regras.ts";

/* ============================================================================
   Visões da aba Ativação (funções puras): filtros comuns, Indicadores, Mapa
   operacional, Ações realizadas, Fotos, Promotoras e Financeiro.
   ========================================================================== */

const PT = "pt-BR";

/* -------------------------------------------------------------------------- */
/* Filtros comuns (na URL)                                                     */
/* -------------------------------------------------------------------------- */

export type Filtros = {
  marca: string;
  evento: string;
  projeto: string;
  cidade: string;
  pessoa: string;
  situacao: string;
  etapa: string;
  busca: string;
};

const um = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 120) : "");

export function lerFiltros(q: Record<string, string | string[] | undefined>): Filtros {
  return {
    marca: um(q.marca),
    evento: um(q.evento),
    projeto: um(q.projeto),
    cidade: um(q.cidade),
    pessoa: um(q.pessoa),
    situacao: um(q.situacao),
    etapa: um(q.etapa),
    busca: um(q.busca),
  };
}

/** "Uberaba" — a chave de cidade dos filtros. */
export const cidadeDe = (a: Pick<AcaoTela, "cidade">) => (a.cidade ? tituloCidade(a.cidade) : "");
/** "Uberaba/MG" — para mostrar. */
export const cidadeUf = (a: Pick<AcaoTela, "cidade" | "uf">) => (a.cidade ? `${tituloCidade(a.cidade)}${a.uf ? `/${a.uf.toUpperCase()}` : ""}` : "");

function bateBusca(a: AcaoTela, busca: string): boolean {
  const q = normalizar(busca);
  if (!q) return true;
  const alvo = normalizar(
    [a.titulo, a.local, a.cidade, a.marca?.nome, a.evento?.nome, a.projeto?.nome, ...a.escalas.map((e) => e.promotora.nome)].filter(Boolean).join(" "),
  );
  return q.split(/\s+/).every((p) => alvo.includes(p));
}

/** Marca, evento, projeto, cidade, pessoa e busca (a situação e a etapa ficam com cada tela). */
export function aplicarFiltros(acoes: AcaoTela[], f: Filtros): AcaoTela[] {
  return acoes.filter(
    (a) =>
      (!f.marca || a.marca?.id === f.marca) &&
      (!f.evento || a.evento?.id === f.evento) &&
      (!f.projeto || a.projeto?.id === f.projeto) &&
      (!f.cidade || cidadeDe(a) === f.cidade) &&
      (!f.pessoa || a.escalas.some((e) => e.promotora.id === f.pessoa)) &&
      bateBusca(a, f.busca),
  );
}

export const cidadesDe = (acoes: AcaoTela[]) =>
  [...new Set(acoes.map(cidadeDe).filter(Boolean))].sort((a, b) => a.localeCompare(b, PT));

/* -------------------------------------------------------------------------- */
/* Indicadores                                                                  */
/* -------------------------------------------------------------------------- */

export type PontoIndicador = {
  rotulo: string;
  titulo: string;
  realizadas: number;
  /** Canceladas e não realizadas. */
  perdidas: number;
  abordagens: number;
  vendas: number;
};

export type DadosIndicadores = {
  painel: DadosPainelAtiv;
  granularidade: Granularidade;
  serie: PontoIndicador[];
  /** Turnos por nota de aceitação (1 a 5). */
  aceitacao: { nota: number; n: number }[];
  porProjeto: { nome: string; acoes: number; realizadas: number; abordagens: number; vendas: number }[];
  semana: { dia: string; abordagens: number; vendas: number; realizadas: number }[];
  dinheiroPorFaixa: { rotulo: string; titulo: string; gasto: number; retorno: number }[];
  /** Ações aprovadas daqui para a frente (dentro do período). */
  agendadas: number;
};

const somaEscalas = (lista: AcaoTela[], campo: "abordagens" | "vendas") =>
  lista.reduce((s, a) => s + a.escalas.reduce((t, e) => t + e[campo], 0), 0);

export function montarIndicadores(acoes: AcaoTela[], periodo: Periodo, agora: Date = new Date()): DadosIndicadores {
  const painel = montarPainelAtiv(acoes, periodo, agora);
  const hoje = painel.hoje;
  const doPeriodo = acoes.filter((a) => a.dia >= periodo.de && a.dia <= periodo.ate);
  const realizadas = doPeriodo.filter((a) => a.situacao === "realizada");
  const perdidas = doPeriodo.filter((a) => a.situacao === "cancelada" || a.situacao === "nao_realizada");
  const { faixas, granularidade } = faixasDoPeriodo(periodo);
  const dentro = (lista: AcaoTela[], de: string, ate: string) => lista.filter((a) => a.dia >= de && a.dia <= ate);

  const serie = faixas.map((f) => {
    const feitas = dentro(realizadas, f.de, f.ate);
    return {
      rotulo: f.rotulo,
      titulo: f.titulo,
      realizadas: feitas.length,
      perdidas: dentro(perdidas, f.de, f.ate).length,
      abordagens: somaEscalas(feitas, "abordagens"),
      vendas: somaEscalas(feitas, "vendas"),
    };
  });

  const contaNota = new Map<number, number>();
  for (const a of realizadas) for (const e of a.escalas) if (e.aceitacao) contaNota.set(e.aceitacao, (contaNota.get(e.aceitacao) ?? 0) + 1);

  const projetos = new Map<string, AcaoTela[]>();
  for (const a of doPeriodo) {
    if (!a.projeto || a.situacao === "reprovada") continue;
    projetos.set(a.projeto.nome, [...(projetos.get(a.projeto.nome) ?? []), a]);
  }

  const semDinheiro = doPeriodo.filter((a) => a.situacao !== "reprovada");
  return {
    painel,
    granularidade,
    serie,
    aceitacao: [1, 2, 3, 4, 5].map((nota) => ({ nota, n: contaNota.get(nota) ?? 0 })),
    porProjeto: [...projetos.entries()]
      .map(([nome, lista]) => {
        const feitas = lista.filter((a) => a.situacao === "realizada");
        return { nome, acoes: lista.length, realizadas: feitas.length, abordagens: somaEscalas(feitas, "abordagens"), vendas: somaEscalas(feitas, "vendas") };
      })
      .sort((a, b) => b.abordagens - a.abordagens || b.acoes - a.acoes),
    semana: DIAS_CURTOS.map((dia, i) => {
      const doDia = realizadas.filter((a) => diaDaSemana(a.dia) === i);
      return { dia, realizadas: doDia.length, abordagens: somaEscalas(doDia, "abordagens"), vendas: somaEscalas(doDia, "vendas") };
    }),
    dinheiroPorFaixa: faixasDoPeriodo(periodo).faixas.map((f) => {
      const fin = somarFinanceiro(dentro(semDinheiro, f.de, f.ate).map(financeiroDaAcao));
      return { rotulo: f.rotulo, titulo: f.titulo, gasto: fin.gasto, retorno: fin.retorno };
    }),
    agendadas: doPeriodo.filter((a) => a.situacao === "aprovada" && a.dia >= hoje).length,
  };
}

/* -------------------------------------------------------------------------- */
/* Mapa operacional                                                             */
/* -------------------------------------------------------------------------- */

export const ESTADOS_MAPA = {
  andamento: { nome: "Em andamento", cor: "#2FA08C" },
  concluida: { nome: "Concluída", cor: "#6FDCA5" },
  aguardando: { nome: "Aguardando início", cor: "#B06BDB" },
  atrasada: { nome: "Atrasada", cor: "#E0600A" },
  nao_realizada: { nome: "Não aconteceu", cor: "#A39BAA" },
} as const;
export type EstadoMapa = keyof typeof ESTADOS_MAPA;

/** App aberto nos últimos 5 minutos conta como online. */
export const ONLINE_MIN = 5;

export type PessoaNoMapa = {
  escalaId: string;
  nome: string;
  fase: "aguardando" | "atrasada" | "em_acao" | "encerrada";
  texto: string;
  online: boolean;
  visto: string | null;
  checkin: { lat: number; lng: number; longe: boolean; distancia: number | null } | null;
};

export type PontoMapa = {
  id: string;
  titulo: string;
  local: string;
  cidade: string;
  marca: string | null;
  evento: string | null;
  horario: string;
  estado: EstadoMapa;
  /** Sem ponto cadastrado: posição aproximada pelo primeiro check-in. */
  aproximado: boolean;
  lat: number | null;
  lng: number | null;
  equipe: PessoaNoMapa[];
  abordagens: number;
  vendas: number;
};

export type DadosMapa = {
  dia: string;
  agora: string;
  pontos: PontoMapa[];
  emCampo: number;
  concluidas: number;
  andamento: number;
  aguardando: number;
  atrasadas: number;
  programadas: number;
  online: number;
  longe: number;
  equipe: (PessoaNoMapa & { acaoId: string; acaoTitulo: string; inicio: string | null })[];
};

function faseNoDia(a: AcaoTela, e: EscalaTela, t: number): PessoaNoMapa["fase"] {
  if (e.checkout) return "encerrada";
  if (e.checkin) return "em_acao";
  if (a.inicio && t > instante(a.dia, a.inicio) + TOLERANCIA_ATRASO_MIN * 60_000) return "atrasada";
  return "aguardando";
}

function textoDaFase(a: AcaoTela, e: EscalaTela, fase: PessoaNoMapa["fase"]): string {
  switch (fase) {
    case "encerrada":
      return `Encerrou às ${horaDe(e.checkout!)}`;
    case "em_acao":
      return `Em ação desde ${horaDe(e.checkin!)}`;
    case "atrasada":
      return `Sem check-in · começava às ${a.inicio}`;
    default:
      return a.inicio ? `Previsto para ${a.inicio}` : "Ainda não chegou";
  }
}

export function montarMapa(acoes: AcaoTela[], dia: string, agora: Date = new Date()): DadosMapa {
  const t = agora.getTime();
  const doDia = acoes.filter((a) => a.dia === dia && PROGRAMADAS.includes(a.situacao));
  const pontos: PontoMapa[] = doDia.map((a) => {
    const equipe = a.escalas.map((e) => {
      const fase = faseNoDia(a, e, t);
      const temPos = e.checkinLat !== null && e.checkinLng !== null;
      return {
        escalaId: e.id,
        nome: e.promotora.nome,
        fase,
        texto: textoDaFase(a, e, fase),
        online: !!e.visto && t - Date.parse(e.visto) <= ONLINE_MIN * 60_000,
        visto: e.visto,
        checkin: temPos ? { lat: e.checkinLat!, lng: e.checkinLng!, longe: checkinLonge(a, e), distancia: distanciaDoCheckin(a, e) } : null,
      };
    });
    let estado: EstadoMapa;
    if (a.situacao === "realizada") estado = "concluida";
    else if (a.situacao === "nao_realizada") estado = "nao_realizada";
    else if (equipe.some((p) => p.fase === "em_acao")) estado = "andamento";
    else if (equipe.length && equipe.every((p) => p.fase === "encerrada")) estado = "concluida";
    else if (equipe.some((p) => p.fase === "atrasada") || (!equipe.length && a.inicio && t > instante(a.dia, a.inicio) + TOLERANCIA_ATRASO_MIN * 60_000)) estado = "atrasada";
    else estado = "aguardando";

    const primeiro = equipe.find((p) => p.checkin)?.checkin ?? null;
    const temPonto = a.lat !== null && a.lng !== null;
    const r = resultadoDe(a.escalas);
    return {
      id: a.id,
      titulo: a.titulo,
      local: a.local,
      cidade: cidadeUf(a),
      marca: a.marca?.nome ?? null,
      evento: a.evento?.nome ?? null,
      horario: a.inicio ? (a.fim ? `${a.inicio}–${a.fim}` : `a partir de ${a.inicio}`) : "sem horário",
      estado,
      aproximado: !temPonto && !!primeiro,
      lat: temPonto ? a.lat : primeiro?.lat ?? null,
      lng: temPonto ? a.lng : primeiro?.lng ?? null,
      equipe,
      abordagens: r.abordagens,
      vendas: r.vendas,
    };
  });

  const ordem: Record<PessoaNoMapa["fase"], number> = { em_acao: 0, atrasada: 1, aguardando: 2, encerrada: 3 };
  const equipe = doDia
    .flatMap((a) => pontos.find((p) => p.id === a.id)!.equipe.map((p) => ({ ...p, acaoId: a.id, acaoTitulo: a.titulo, inicio: a.inicio })))
    .sort((x, y) => ordem[x.fase] - ordem[y.fase] || (x.inicio ?? "").localeCompare(y.inicio ?? "") || x.nome.localeCompare(y.nome, PT));

  return {
    dia,
    agora: agora.toISOString(),
    pontos,
    emCampo: equipe.filter((p) => p.fase === "em_acao").length,
    concluidas: pontos.filter((p) => p.estado === "concluida").length,
    andamento: pontos.filter((p) => p.estado === "andamento").length,
    aguardando: pontos.filter((p) => p.estado === "aguardando").length,
    atrasadas: pontos.filter((p) => p.estado === "atrasada").length,
    programadas: pontos.length,
    online: equipe.filter((p) => p.online).length,
    longe: equipe.filter((p) => p.checkin?.longe).length,
    equipe,
  };
}

/* -------------------------------------------------------------------------- */
/* Ações realizadas                                                             */
/* -------------------------------------------------------------------------- */

export const FILTROS_REALIZADAS = [
  { id: "", rotulo: "Todas que foram a campo" },
  { id: "realizada", rotulo: "Realizadas" },
  { id: "andamento", rotulo: "Em andamento" },
  { id: "nao_realizada", rotulo: "Não aconteceram" },
] as const;

export type LinhaRealizada = {
  id: string;
  dia: string;
  inicio: string | null;
  fim: string | null;
  titulo: string;
  local: string;
  cidade: string;
  marca: string | null;
  evento: string | null;
  projeto: string | null;
  situacao: { chave: string; nome: string; cor: string };
  equipe: { nome: string; presente: boolean }[];
  presentes: number;
  primeiroCheckin: string | null;
  ultimoCheckout: string | null;
  /** Minutos do 1º check-in em relação ao início (negativo = adiantado). */
  atrasoMin: number | null;
  pontual: boolean | null;
  horas: number;
  resultado: Resultado;
  publico: number | null;
  etapas: EtapaFoto[];
  fotos: number;
  ocorrencias: number;
  abertas: number;
};

/** Foi a campo: realizada, não realizada ou aprovada com alguém que já fez check-in. */
export const foiACampo = (a: AcaoTela) =>
  a.situacao === "realizada" || a.situacao === "nao_realizada" || (a.situacao === "aprovada" && a.escalas.some((e) => e.checkin));

export function linhasRealizadas(acoes: AcaoTela[], situacao: string): LinhaRealizada[] {
  return acoes
    .filter(foiACampo)
    .filter((a) => {
      if (!situacao) return true;
      if (situacao === "andamento") return situacaoExibida(a).chave === "andamento";
      return a.situacao === situacao;
    })
    .map((a) => {
      const presentes = a.escalas.filter((e) => e.checkin);
      const checkins = presentes.map((e) => e.checkin!).sort();
      const checkouts = presentes.map((e) => e.checkout).filter((x): x is string => !!x).sort();
      const primeiro = checkins[0] ?? null;
      const pontos = presentes.map((e) => pontual(a, e)).filter((x): x is boolean => x !== null);
      const todasFotos = a.escalas.flatMap((e) => e.fotos);
      const ocorrencias = a.escalas.flatMap((e) => e.ocorrencias);
      return {
        id: a.id,
        dia: a.dia,
        inicio: a.inicio,
        fim: a.fim,
        titulo: a.titulo,
        local: a.local,
        cidade: cidadeUf(a),
        marca: a.marca?.nome ?? null,
        evento: a.evento?.nome ?? null,
        projeto: a.projeto?.nome ?? null,
        situacao: situacaoExibida(a),
        equipe: a.escalas.map((e) => ({ nome: e.promotora.nome, presente: !!e.checkin })),
        presentes: presentes.length,
        primeiroCheckin: primeiro,
        ultimoCheckout: checkouts.length === presentes.length && checkouts.length ? checkouts[checkouts.length - 1] : null,
        atrasoMin: primeiro && a.inicio ? Math.round((Date.parse(primeiro) - instante(a.dia, a.inicio)) / 60_000) : null,
        pontual: pontos.length ? pontos.every(Boolean) : null,
        horas: presentes.reduce((s, e) => s + (horasEmAcao(e) ?? 0), 0),
        resultado: resultadoDe(presentes),
        publico: a.publicoReal,
        etapas: ETAPAS_FOTO.filter((x) => etapasComFoto(todasFotos).has(x)),
        fotos: todasFotos.length,
        ocorrencias: ocorrencias.length,
        abertas: ocorrencias.filter((o) => !o.tratada).length,
      };
    })
    .sort((x, y) => y.dia.localeCompare(x.dia) || (y.inicio ?? "").localeCompare(x.inicio ?? ""));
}

/* -------------------------------------------------------------------------- */
/* Fotos                                                                        */
/* -------------------------------------------------------------------------- */

export type ItemFoto = {
  id: string;
  url: string;
  etapa: EtapaFoto;
  em: string;
  acaoId: string;
  acaoTitulo: string;
  dia: string;
  marca: string | null;
  evento: string | null;
  projeto: string | null;
  cidade: string;
  pessoa: Ref;
  escalaId: string;
  exemplo: boolean;
};

export function listarFotos(acoes: AcaoTela[], f: Pick<Filtros, "pessoa" | "etapa">): ItemFoto[] {
  const itens: ItemFoto[] = [];
  for (const a of acoes) {
    for (const e of a.escalas) {
      if (f.pessoa && e.promotora.id !== f.pessoa) continue;
      for (const foto of e.fotos) {
        if (f.etapa && foto.etapa !== f.etapa) continue;
        itens.push({
          id: foto.id,
          url: foto.url,
          etapa: foto.etapa,
          em: foto.em,
          acaoId: a.id,
          acaoTitulo: a.titulo,
          dia: a.dia,
          marca: a.marca?.nome ?? null,
          evento: a.evento?.nome ?? null,
          projeto: a.projeto?.nome ?? null,
          cidade: cidadeUf(a),
          pessoa: e.promotora,
          escalaId: e.id,
          exemplo: a.exemplo,
        });
      }
    }
  }
  const ordemEtapa = (x: EtapaFoto) => ETAPAS_FOTO.indexOf(x);
  return itens.sort(
    (x, y) => y.dia.localeCompare(x.dia) || x.acaoTitulo.localeCompare(y.acaoTitulo, PT) || x.pessoa.nome.localeCompare(y.pessoa.nome, PT) || ordemEtapa(x.etapa) - ordemEtapa(y.etapa) || x.em.localeCompare(y.em),
  );
}

/** Antes e depois de cada turno: a 1ª foto da montagem e a última do encerramento. */
export function antesEDepois(fotos: ItemFoto[]): { chave: string; antes: ItemFoto | null; depois: ItemFoto | null; base: ItemFoto }[] {
  const grupos = new Map<string, ItemFoto[]>();
  for (const f of fotos) grupos.set(f.escalaId, [...(grupos.get(f.escalaId) ?? []), f]);
  return [...grupos.entries()]
    .map(([chave, lista]) => {
      const antes = lista.find((f) => f.etapa === "montagem") ?? null;
      const depois = [...lista].reverse().find((f) => f.etapa === "encerramento") ?? null;
      return { chave, antes, depois, base: lista[0] };
    })
    .filter((g) => g.antes || g.depois);
}

/* -------------------------------------------------------------------------- */
/* Promotoras                                                                    */
/* -------------------------------------------------------------------------- */

export type CadastroPessoa = Ref & { cidade: string; whatsapp: string; cache: number | null; ativa: boolean; exemplo: boolean };

export type HojeDaPessoa = {
  estado: "sem_escala" | "aguardando" | "atrasada" | "em_acao" | "encerrou";
  texto: string;
  acaoId: string | null;
  online: boolean;
};

export const NOME_HOJE: Record<HojeDaPessoa["estado"], { nome: string; cor: string }> = {
  em_acao: { nome: "Em ação", cor: "#2FA08C" },
  atrasada: { nome: "Atrasada", cor: "#E0600A" },
  aguardando: { nome: "Escalada hoje", cor: "#B06BDB" },
  encerrou: { nome: "Encerrou hoje", cor: "#6FDCA5" },
  sem_escala: { nome: "Sem ação hoje", cor: "#76697F" },
};

export type LinhaMonitor = LinhaPromotora & {
  cidade: string;
  whatsapp: string;
  ativa: boolean;
  exemplo: boolean;
  hoje: HojeDaPessoa;
  ultimoRegistro: string | null;
  ocorrencias: number;
  caches: number;
  cachesPagos: number;
  cachesAPagar: number;
};

function hojeDaPessoa(id: string, acoesDeHoje: AcaoTela[], t: number): HojeDaPessoa {
  const minhas = acoesDeHoje
    .filter((a) => PROGRAMADAS.includes(a.situacao))
    .flatMap((a) => a.escalas.filter((e) => e.promotora.id === id).map((e) => ({ a, e })));
  if (!minhas.length) return { estado: "sem_escala", texto: "—", acaoId: null, online: false };
  const online = minhas.some(({ e }) => !!e.visto && t - Date.parse(e.visto) <= ONLINE_MIN * 60_000);
  const fases = minhas.map(({ a, e }) => ({ a, e, fase: faseNoDia(a, e, t) }));
  const pega = (f: PessoaNoMapa["fase"]) => fases.find((x) => x.fase === f);
  const emAcao = pega("em_acao");
  if (emAcao) return { estado: "em_acao", texto: `${emAcao.a.titulo} · desde ${horaDe(emAcao.e.checkin!)}`, acaoId: emAcao.a.id, online };
  const atrasada = pega("atrasada");
  if (atrasada) return { estado: "atrasada", texto: `${atrasada.a.titulo} · começava às ${atrasada.a.inicio}`, acaoId: atrasada.a.id, online };
  const aguardando = pega("aguardando");
  if (aguardando) return { estado: "aguardando", texto: `${aguardando.a.titulo}${aguardando.a.inicio ? ` · às ${aguardando.a.inicio}` : ""}`, acaoId: aguardando.a.id, online };
  const fim = fases[fases.length - 1];
  return { estado: "encerrou", texto: `${fim.a.titulo} · saiu às ${horaDe(fim.e.checkout!)}`, acaoId: fim.a.id, online };
}

/** Quanto vale o turno trabalhado (cachê de quem fez check-in em ação que foi a campo). */
const turnosPagaveis = (acoes: AcaoTela[]) =>
  acoes
    .filter((a) => PROGRAMADAS.includes(a.situacao) || a.situacao === "cancelada")
    .flatMap((a) => a.escalas.filter((e) => e.checkin && (e.cache ?? 0) > 0).map((e) => ({ a, e })));

export function monitorPromotoras(
  acoes: AcaoTela[],
  acoesDeHoje: AcaoTela[],
  pessoas: CadastroPessoa[],
  agora: Date = new Date(),
): LinhaMonitor[] {
  const hoje = hojeBR(agora);
  const t = agora.getTime();
  const ranking = new Map(rankingPromotoras(acoes, hoje).map((l) => [l.id, l]));
  const turnos = turnosPagaveis(acoes);
  const todasEscalas = [...acoes, ...acoesDeHoje].flatMap((a) => a.escalas);

  return pessoas
    .map((p) => {
      const base: LinhaPromotora = ranking.get(p.id) ?? {
        id: p.id,
        nome: p.nome,
        escaladas: 0,
        presentes: 0,
        horas: 0,
        pontualidade: null,
        abordagens: 0,
        vendas: 0,
        conversao: null,
        aceitacao: null,
        fotos: null,
        nota: 0,
      };
      const minhas = todasEscalas.filter((e) => e.promotora.id === p.id);
      const marcas = minhas.flatMap((e) => [e.checkin, e.checkout, e.visto, ...e.fotos.map((f) => f.em), ...e.ocorrencias.map((o) => o.em)]).filter((x): x is string => !!x);
      const meusTurnos = turnos.filter(({ e }) => e.promotora.id === p.id);
      const pagos = meusTurnos.filter(({ e }) => e.cachePago).reduce((s, { e }) => s + (e.cache ?? 0), 0);
      const total = meusTurnos.reduce((s, { e }) => s + (e.cache ?? 0), 0);
      return {
        ...base,
        nome: p.nome,
        cidade: p.cidade,
        whatsapp: p.whatsapp,
        ativa: p.ativa,
        exemplo: p.exemplo,
        hoje: hojeDaPessoa(p.id, acoesDeHoje, t),
        ultimoRegistro: marcas.sort().at(-1) ?? null,
        ocorrencias: acoes.flatMap((a) => a.escalas.filter((e) => e.promotora.id === p.id)).reduce((s, e) => s + e.ocorrencias.length, 0),
        caches: total,
        cachesPagos: pagos,
        cachesAPagar: total - pagos,
      };
    })
    .filter((l) => l.ativa || l.escaladas > 0 || l.hoje.estado !== "sem_escala")
    .sort((a, b) => {
      const ordem = { em_acao: 0, atrasada: 1, aguardando: 2, encerrou: 3, sem_escala: 4 };
      return ordem[a.hoje.estado] - ordem[b.hoje.estado] || b.nota - a.nota || b.escaladas - a.escaladas || a.nome.localeCompare(b.nome, PT);
    });
}

/* -------------------------------------------------------------------------- */
/* Financeiro                                                                    */
/* -------------------------------------------------------------------------- */

/** Entram no financeiro as ações que foram aprovadas (mesmo as que depois caíram). */
export const ENTRAM_NO_FINANCEIRO = ["aprovada", "realizada", "nao_realizada", "cancelada"] as const;
const entra = (a: AcaoTela) => (ENTRAM_NO_FINANCEIRO as readonly string[]).includes(a.situacao);

export type IndicesDinheiro = {
  /** resultado ÷ retorno, em %. */
  margem: number | null;
  custoPorAcao: number | null;
  custoPorAbordagem: number | null;
  custoPorAmostra: number | null;
  abordagens: number;
  amostras: number;
};

export type LinhaFinGrupo = Financeiro & IndicesDinheiro & { nome: string; acoes: number; realizadas: number };

export type LinhaFinAcao = Financeiro &
  IndicesDinheiro & {
    id: string;
    dia: string;
    titulo: string;
    cidade: string;
    marca: string | null;
    evento: string | null;
    projeto: string | null;
    situacao: { chave: string; nome: string; cor: string };
    presentes: number;
    outrosCustos: number;
  };

export type CachesDaPessoa = {
  id: string;
  nome: string;
  turnos: number;
  total: number;
  pago: number;
  aPagar: number;
  itens: { escalaId: string; acaoId: string; titulo: string; dia: string; valor: number; pago: string | null; pagoPor: string | null }[];
};

export type DadosFinanceiro = {
  total: Financeiro & IndicesDinheiro & { acoes: number; realizadas: number };
  porMarca: LinhaFinGrupo[];
  porEvento: LinhaFinGrupo[];
  porProjeto: LinhaFinGrupo[];
  porMes: (LinhaFinGrupo & { chave: string })[];
  custosPorCategoria: { categoria: string; valor: number }[];
  retornoPorCategoria: { categoria: string; valor: number }[];
  acoes: LinhaFinAcao[];
  caches: CachesDaPessoa[];
  cachesTotal: number;
  cachesPagos: number;
};

function indices(f: Financeiro, lista: AcaoTela[]): IndicesDinheiro {
  const feitas = lista.filter((a) => a.situacao === "realizada" || a.escalas.some((e) => e.checkin));
  const r = resultadoDe(feitas.flatMap((a) => a.escalas.filter((e) => e.checkin)));
  const comGasto = lista.filter((a) => financeiroDaAcao(a).gasto > 0).length;
  return {
    margem: porcentagem(f.resultado, f.retorno),
    custoPorAcao: razao(f.gasto, comGasto),
    custoPorAbordagem: f.gasto > 0 ? razao(f.gasto, r.abordagens) : null,
    custoPorAmostra: f.gasto > 0 ? razao(f.gasto, r.amostras) : null,
    abordagens: r.abordagens,
    amostras: r.amostras,
  };
}

function grupoFin(nome: string, lista: AcaoTela[]): LinhaFinGrupo {
  const f = somarFinanceiro(lista.map(financeiroDaAcao));
  return { nome, acoes: lista.length, realizadas: lista.filter((a) => a.situacao === "realizada").length, ...f, ...indices(f, lista) };
}

function agruparFin(lista: AcaoTela[], chave: (a: AcaoTela) => string | null): LinhaFinGrupo[] {
  const m = new Map<string, AcaoTela[]>();
  for (const a of lista) {
    const k = chave(a);
    if (k) m.set(k, [...(m.get(k) ?? []), a]);
  }
  return [...m.entries()].map(([nome, l]) => grupoFin(nome, l)).sort((a, b) => b.gasto + b.retorno - (a.gasto + a.retorno) || a.nome.localeCompare(b.nome, PT));
}

export function montarFinanceiro(acoes: AcaoTela[]): DadosFinanceiro {
  const lista = acoes.filter(entra);
  const tot = somarFinanceiro(lista.map(financeiroDaAcao));

  const custos = new Map<string, number>();
  const retornos = new Map<string, number>();
  for (const a of lista) {
    const cachesAuto = financeiroDaAcao(a).cachesAutomaticos;
    if (cachesAuto) custos.set("Cachês da equipe (app)", (custos.get("Cachês da equipe (app)") ?? 0) + cachesAuto);
    for (const l of a.lancamentos) {
      const m = l.tipo === "custo" ? custos : retornos;
      m.set(l.categoria, (m.get(l.categoria) ?? 0) + l.valor);
    }
  }
  const ordenar = (m: Map<string, number>) => [...m.entries()].map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor);

  const meses = new Map<string, AcaoTela[]>();
  for (const a of lista) meses.set(a.dia.slice(0, 7), [...(meses.get(a.dia.slice(0, 7)) ?? []), a]);
  const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  const turnos = turnosPagaveis(lista);
  const pessoas = new Map<string, CachesDaPessoa>();
  for (const { a, e } of turnos) {
    const p = pessoas.get(e.promotora.id) ?? { id: e.promotora.id, nome: e.promotora.nome, turnos: 0, total: 0, pago: 0, aPagar: 0, itens: [] };
    const v = e.cache ?? 0;
    p.turnos++;
    p.total += v;
    if (e.cachePago) p.pago += v;
    else p.aPagar += v;
    p.itens.push({ escalaId: e.id, acaoId: a.id, titulo: a.titulo, dia: a.dia, valor: v, pago: e.cachePago, pagoPor: e.cachePagoPor });
    pessoas.set(e.promotora.id, p);
  }

  return {
    total: { ...tot, ...indices(tot, lista), acoes: lista.length, realizadas: lista.filter((a) => a.situacao === "realizada").length },
    porMarca: agruparFin(lista, (a) => a.marca?.nome ?? "Sem marca"),
    porEvento: agruparFin(lista, (a) => a.evento?.nome ?? "Sem evento"),
    porProjeto: agruparFin(lista, (a) => a.projeto?.nome ?? "Sem projeto"),
    porMes: [...meses.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([chave, l]) => {
        const [ano, mes] = chave.split("-").map(Number);
        return { chave, ...grupoFin(`${NOMES_MES[mes - 1]}/${String(ano).slice(2)}`, l) };
      }),
    custosPorCategoria: ordenar(custos),
    retornoPorCategoria: ordenar(retornos),
    acoes: lista
      .map((a) => {
        const f = financeiroDaAcao(a);
        return {
          id: a.id,
          dia: a.dia,
          titulo: a.titulo,
          cidade: cidadeUf(a),
          marca: a.marca?.nome ?? null,
          evento: a.evento?.nome ?? null,
          projeto: a.projeto?.nome ?? null,
          situacao: situacaoExibida(a),
          presentes: a.escalas.filter((e) => e.checkin).length,
          outrosCustos: f.gasto - f.cachesAutomaticos,
          ...f,
          ...indices(f, [a]),
        };
      })
      .sort((x, y) => y.dia.localeCompare(x.dia) || x.titulo.localeCompare(y.titulo, PT)),
    caches: [...pessoas.values()]
      .map((p) => ({ ...p, itens: p.itens.sort((x, y) => y.dia.localeCompare(x.dia)) }))
      .sort((a, b) => b.aPagar - a.aPagar || b.total - a.total || a.nome.localeCompare(b.nome, PT)),
    cachesTotal: turnos.reduce((s, { e }) => s + (e.cache ?? 0), 0),
    cachesPagos: turnos.filter(({ e }) => e.cachePago).reduce((s, { e }) => s + (e.cache ?? 0), 0),
  };
}

/* -------------------------------------------------------------------------- */
/* Projeto do gestor                                                             */
/* -------------------------------------------------------------------------- */

export type ResumoProjeto = {
  acoes: number;
  realizadas: number;
  proximas: number;
  resultado: Resultado;
  financeiro: Financeiro;
  fotos: number;
  pontualidade: number | null;
};

export function resumoDoProjeto(acoes: AcaoTela[], agora: Date = new Date()): ResumoProjeto {
  const hoje = hojeBR(agora);
  const feitas = acoes.filter((a) => a.situacao === "realizada");
  const presentes = acoes.filter((a) => PROGRAMADAS.includes(a.situacao)).flatMap((a) => a.escalas.filter((e) => e.checkin).map((e) => ({ a, e })));
  const pontos = presentes.map(({ a, e }) => pontual(a, e)).filter((x): x is boolean => x !== null);
  return {
    acoes: acoes.filter((a) => a.situacao !== "reprovada").length,
    realizadas: feitas.length,
    proximas: acoes.filter((a) => a.dia >= hoje && ["aprovada", "pendente", "ajuste", "rascunho"].includes(a.situacao)).length,
    resultado: resultadoDe(presentes.map(({ e }) => e)),
    financeiro: somarFinanceiro(acoes.filter(entra).map(financeiroDaAcao)),
    fotos: acoes.reduce((s, a) => s + a.escalas.reduce((t, e) => t + e.fotos.length, 0), 0),
    pontualidade: pontos.length ? (pontos.filter(Boolean).length / pontos.length) * 100 : null,
  };
}

/* Reexporta o que as telas usam junto. */
export { COR_SITUACAO, NOME_SITUACAO, fotosCompletas };
