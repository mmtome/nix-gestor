import "server-only";
import { db } from "./db";
import {
  buscar,
  CAMPOS_MIDIA,
  comentariosDoPost,
  credencialDaConta,
  demografia,
  FATIA,
  formato,
  horariosOnline,
  metrica,
  proxima,
  semRepetidos,
  tentar,
  total,
  type Credencial,
  type Media,
} from "./insights";
import type { ComentarioApi } from "./comunidade";
import { resumirComentarios, resumirPosts } from "./comunidade";
import { resumirDirect } from "./direct";
import { conversasGuardadas } from "./directApi";
import {
  CHAVES_KPI,
  diaDe,
  diasDoPeriodo,
  faixasDoPeriodo,
  granularidadeDe,
  inicioDoDia,
  lerOsNumeros,
  periodoAnterior,
  rotuloTipoDeView,
  somarDias,
  type ChaveKpi,
  type DadosPainel,
  type Par,
  type Periodo,
  type PontoSerie,
  type PostPainel,
  type ResultadoPainel,
} from "./painel";

/* ============================================================================
   Dashboard de resultados — os números do relatório para qualquer período.

   As mesmas fontes do relatório mensal:
   - métricas de conta (total_value) direto da Meta, para o período e para o
     período anterior do mesmo tamanho;
   - posts publicados no período, com as métricas de cada um;
   - alcance dia a dia (time_series) para o gráfico de evolução;
   - demografia e horários online, que a Meta só dá "de agora";
   - stories e Direct guardados no banco pela coleta automática (a API só dá
     os números de um story nas 24 h em que ele está no ar e só entrega as 20
     últimas mensagens de cada conversa).

   Nada aqui lança: o que a Meta recusar vira aviso e o resto aparece.

   PRAZO. A Vercel corta a função em `maxDuration` e a página cai inteira.
   Conta grande num período longo (o ano todo, centenas de posts) passa
   disso fácil, então cada parte tem hora para acabar: o que não chegou a
   tempo fica de fora com aviso, e a folha sai com o resto.
   ========================================================================== */

/** Até quando (ms desde o início) as leituras principais e os comentários podem ir. */
const PRAZO_LEITURAS = 30_000;
const PRAZO_COMENTARIOS = 40_000;

/** `tentar` com hora para acabar: passou do prazo, vira erro "demorou demais". */
function pedir<T>(f: () => Promise<T>, ate: number): Promise<{ v?: T; erro?: string }> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<{ erro: string }>((ok) => {
    relogio = setTimeout(() => ok({ erro: "a Meta demorou demais" }), Math.max(500, ate - Date.now()));
  });
  return Promise.race([tentar(f), limite]).finally(() => clearTimeout(relogio));
}

/** Métricas de conta pedidas juntas (uma chamada por fatia de 30 dias). */
const BASICAS = [
  "views",
  "reach",
  "accounts_engaged",
  "total_interactions",
  "likes",
  "comments",
  "shares",
  "saves",
  "replies",
] as const;

type Totais = Partial<Record<(typeof BASICAS)[number], number>>;

const fatias = (since: number, until: number) => {
  const r: [number, number][] = [];
  for (let de = since; de < until; de += FATIA) r.push([de, Math.min(de + FATIA, until)]);
  return r;
};

/**
 * Os totais de conta do período. Primeiro tudo num pedido só; se a Meta
 * recusar (uma métrica inexistente derruba o pedido inteiro), uma a uma.
 */
async function totaisDaConta(
  cred: Credencial,
  since: number,
  until: number,
): Promise<{ t: Totais; falhas: string[]; incompletas: string[] }> {
  const juntas = await tentar(async () => {
    const soma: Totais = {};
    const porFatia: Record<string, number[]> = {};
    const respostas = await Promise.all(
      fatias(since, until).map(([de, ate]) =>
        buscar<{ data?: { name: string; total_value?: { value?: number } }[] }>(
          `${cred.igUserId}/insights?metric=${BASICAS.join(",")}&period=day&metric_type=total_value&since=${de}&until=${ate}`,
          cred,
        ),
      ),
    );
    for (const r of respostas) {
      for (const d of r.data ?? []) {
        const k = d.name as (typeof BASICAS)[number];
        const v = d.total_value?.value ?? 0;
        soma[k] = (soma[k] ?? 0) + v;
        (porFatia[k] ??= []).push(v);
      }
    }
    // Zero nas primeiras fatias e número depois: é onde o histórico da Meta
    // começa, não um mês parado. O total dessa métrica está incompleto.
    const incompletas = Object.entries(porFatia)
      .filter(([, v]) => v.length > 1 && v[0] === 0 && v.some((x) => x > 0))
      .map(([k]) => k);
    return { soma, incompletas };
  });
  if (juntas.v && Object.keys(juntas.v.soma).length) {
    return { t: juntas.v.soma, falhas: [], incompletas: juntas.v.incompletas };
  }

  const uma = await Promise.all(BASICAS.map((m) => tentar(() => totalParalelo(cred, m, since, until))));
  const t: Totais = {};
  const falhas: string[] = [];
  BASICAS.forEach((m, i) => {
    const r = uma[i];
    if (r.v) t[m] = r.v.valor;
    else falhas.push(m);
  });
  return { t, falhas, incompletas: [] };
}

const NOME_METRICA: Record<string, string> = {
  views: "visualizações",
  reach: "alcance",
  accounts_engaged: "contas engajadas",
  total_interactions: "interações",
  likes: "curtidas",
  comments: "comentários",
  shares: "compartilhamentos",
  saves: "salvos",
  replies: "respostas a stories",
};

/** Uma métrica dia a dia (time_series). A chave é o dia AAAA-MM-DD. */
async function serieDiaria(cred: Credencial, nome: string, since: number, until: number) {
  const respostas = await Promise.all(
    fatias(since, until).map(([de, ate]) =>
      buscar<{ data?: { values?: { value?: number; end_time?: string }[] }[] }>(
        `${cred.igUserId}/insights?metric=${nome}&period=day&metric_type=time_series&since=${de}&until=${ate}`,
        cred,
      ),
    ),
  );
  const dias = new Map<string, number>();
  for (const r of respostas) {
    for (const v of r.data?.[0]?.values ?? []) {
      if (!v.end_time) continue;
      // `end_time` é a meia-noite (Pacífico) que FECHA o dia: o dia é o de antes.
      const dia = new Date(new Date(v.end_time).getTime() - 12 * 3600_000).toISOString().slice(0, 10);
      dias.set(dia, (dias.get(dia) ?? 0) + (v.value ?? 0));
    }
  }
  return dias;
}

/** `total` com as fatias de 30 dias pedidas ao mesmo tempo (no relatório elas vão uma a uma). */
async function totalParalelo(cred: Credencial, nome: string, since: number, until: number, quebra?: string) {
  const partes = await Promise.all(fatias(since, until).map(([de, ate]) => total(cred, nome, de, ate, quebra)));
  const porDimensao: Record<string, number> = {};
  for (const p of partes) {
    for (const [k, v] of Object.entries(p.porDimensao)) porDimensao[k] = (porDimensao[k] ?? 0) + v;
  }
  return { valor: partes.reduce((s, p) => s + p.valor, 0), porDimensao };
}

/** Novos seguidores menos os que deixaram de seguir. */
async function saldoParalelo(cred: Credencial, since: number, until: number) {
  const t = await totalParalelo(cred, "follows_and_unfollows", since, until, "follow_type");
  const ganhos = t.porDimensao.FOLLOWER ?? 0;
  const perdidos = t.porDimensao.NON_FOLLOWER ?? 0;
  return { ganhos, perdidos, saldo: ganhos - perdidos };
}

type PaginaMidias = { data?: Media[]; paging?: { next?: string } };

/**
 * Posts do período e, se der tempo, os do período anterior (só para comparar
 * contagens e médias). A lista da Meta vem do mais novo para o mais antigo:
 * o período atual é lido enquanto houver prazo; o anterior, só se sobrar.
 *
 * `boost_ads_list` marca o post turbinado (os números do post são só os
 * orgânicos). Se a Meta recusar o campo, a lista vem sem a marca.
 */
async function midiasComPrazo(cred: Credencial, inicio: Date, inicioAnt: Date, prazo: number) {
  const base = `${cred.igUserId}/media?limit=100&fields=${CAMPOS_MIDIA}`;
  const comBoost = await tentar(() => buscar<PaginaMidias>(`${base},boost_ads_list`, cred));
  const marcaTurbinado = !!comBoost.v;
  let primeira: PaginaMidias | null = comBoost.v ?? null;
  let url = base;
  const midias: Media[] = [];
  let atualCompleto = false;
  let anteriorCompleto = false;
  for (let pagina = 0; pagina < 40; pagina++) {
    if (Date.now() > prazo) break;
    const r = primeira ?? (await buscar<PaginaMidias>(url, cred));
    primeira = null;
    const lote = r.data ?? [];
    midias.push(...lote);
    const ultima = lote.at(-1)?.timestamp;
    const maisAntiga = ultima ? new Date(ultima) : null;
    if (!r.paging?.next || !maisAntiga || maisAntiga < inicioAnt) {
      atualCompleto = anteriorCompleto = true;
      break;
    }
    if (maisAntiga < inicio) atualCompleto = true;
    url = proxima(r.paging.next);
  }
  return { midias, atualCompleto, anteriorCompleto, marcaTurbinado };
}

/** Comentários dos posts, oito posts por vez, até o prazo. */
async function comentariosComPrazo(cred: Credencial, posts: Media[], prazo: number) {
  const todos: ComentarioApi[] = [];
  let lidos = 0;
  for (let i = 0; i < posts.length; i += 8) {
    if (Date.now() > prazo) break;
    const lote = posts.slice(i, i + 8);
    const r = await pedir(() => Promise.all(lote.map((m) => comentariosDoPost(cred, m.id))), prazo);
    if (!r.v) break;
    for (const l of r.v) todos.push(...l);
    lidos += lote.length;
  }
  return { todos, lidos };
}

const somaNoIntervalo = (dias: Map<string, number> | undefined, de: string, ate: string) => {
  if (!dias || !dias.size) return null;
  let s = 0;
  let achou = false;
  for (const [d, v] of dias) {
    if (d >= de && d <= ate) {
      s += v;
      achou = true;
    }
  }
  return achou ? s : null;
};

function legendaCurta(m: Media) {
  const l = (m.caption ?? "").split("\n")[0].replace(/\s+/g, " ").trim();
  return l.length > 70 ? l.slice(0, 67).trimEnd() + "…" : l;
}

const media = (soma: number, n: number) => (n ? soma / n : null);

/* ------------------------------------------------------------------ cache */

/* Os números da Meta mudam devagar (atrasam até 48 h) e cada abertura custa
   dezenas de chamadas. Dez minutos de memória por período; "Atualizar"
   passa por cima. É por instância do servidor, e tudo bem perder. */
const CACHE = new Map<string, { em: number; r: ResultadoPainel }>();
const VALIDADE = 10 * 60_000;

export async function montarPainel(
  projectId: string,
  periodo: Periodo,
  { renovar = false }: { renovar?: boolean } = {},
): Promise<ResultadoPainel> {
  const chave = `${projectId}|${periodo.de}|${periodo.ate}`;
  const guardado = CACHE.get(chave);
  if (!renovar && guardado && Date.now() - guardado.em < VALIDADE) return guardado.r;

  const r = await montar(projectId, periodo);
  if (r.ok) {
    CACHE.set(chave, { em: Date.now(), r });
    if (CACHE.size > 50) CACHE.delete(CACHE.keys().next().value!);
  }
  return r;
}

async function montar(projectId: string, periodo: Periodo): Promise<ResultadoPainel> {
  const conta = await db.instagramAccount.findUnique({
    where: { projectId },
    select: { username: true, igUserId: true, accessToken: true, directDesde: true, conectadoEm: true },
  });
  const cred = credencialDaConta(conta);
  if (!conta || !cred) {
    return {
      ok: false,
      semConta: true,
      motivo: "Este projeto ainda não tem conta do Instagram conectada. Conecte na aba Relatório.",
    };
  }

  const anterior = periodoAnterior(periodo);
  const dias = diasDoPeriodo(periodo);
  const agoraMs = Date.now();
  const agora = Math.floor(agoraMs / 1000);
  const seg = (d: Date) => Math.floor(d.getTime() / 1000);

  const inicio = inicioDoDia(periodo.de);
  const fim = new Date(Math.min(inicioDoDia(somarDias(periodo.ate, 1)).getTime(), agoraMs));
  const inicioAnt = inicioDoDia(anterior.de);
  const since = seg(inicio);
  const until = seg(fim);
  const sinceAnt = seg(inicioAnt);
  if (since >= until) return { ok: false, motivo: "Esse período ainda não começou." };

  const avisos: string[] = [];

  const t0 = Date.now();
  const prazo = t0 + PRAZO_LEITURAS;
  const pede = <T,>(f: () => Promise<T>) => pedir(f, prazo);

  /* ------------------------------- perfil ------------------------------- */
  const perfil = await pedir(
    () => buscar<{ followers_count?: number; username?: string }>(`${cred.igUserId}?fields=followers_count,username`, cred),
    t0 + 15_000,
  );
  if (perfil.erro) return { ok: false, motivo: `A Meta recusou a leitura da conta: ${perfil.erro}` };
  const username = perfil.v?.username ?? conta.username;

  /* ------------------------ tudo o que é independente ---------------------- */
  const trintaDiasAtras = agora - 30 * 86400 + 3600;
  const [
    totAtual,
    totAnt,
    cliques,
    cliquesAnt,
    saldo,
    saldoAnt,
    depois,
    porTipo,
    alcanceDia,
    alcanceDiaAnt,
    novosDia,
    idades,
    cidades,
    generos,
    horas,
    midias,
    storiesDb,
    primeiroStory,
    conversas,
  ] = await Promise.all([
    pede(() => totaisDaConta(cred, since, until)),
    pede(() => totaisDaConta(cred, sinceAnt, since)),
    pede(() => totalParalelo(cred, "website_clicks", since, until)),
    pede(() => totalParalelo(cred, "website_clicks", sinceAnt, since)),
    pede(() => saldoParalelo(cred, since, until)),
    pede(() => saldoParalelo(cred, sinceAnt, since)),
    until < agora - 3600
      ? pede(() => saldoParalelo(cred, until, agora))
      : Promise.resolve({ v: { ganhos: 0, perdidos: 0, saldo: 0 }, erro: undefined }),
    pede(() => totalParalelo(cred, "views", since, until, "media_product_type")),
    pede(() => serieDiaria(cred, "reach", since, until)),
    pede(() => serieDiaria(cred, "reach", sinceAnt, since)),
    // A Meta só dá novos seguidores por dia nos últimos 30 dias.
    until > trintaDiasAtras
      ? pede(() => serieDiaria(cred, "follower_count", Math.max(since, trintaDiasAtras), until))
      : Promise.resolve({ v: undefined, erro: undefined }),
    pede(() => demografia(cred, "age")),
    pede(() => demografia(cred, "city")),
    pede(() => demografia(cred, "gender")),
    pede(() => horariosOnline(cred)),
    // A lista de posts para sozinha antes do prazo (e devolve o que leu); o `pede` é a rede.
    pede(() => midiasComPrazo(cred, inicio, inicioAnt, prazo - 3_000)),
    db.storyColetado.findMany({
      where: { projectId, publicadoEm: { gte: inicioAnt, lt: fim } },
      select: { publicadoEm: true, views: true, reach: true, respostas: true, interacoes: true, compartilhamentos: true },
    }),
    db.storyColetado.findFirst({ where: { projectId }, orderBy: { publicadoEm: "asc" }, select: { publicadoEm: true } }),
    conversasGuardadas(projectId, inicioAnt, fim).catch(() => []),
  ]);

  const vazio = { t: {} as Totais, falhas: [] as string[], incompletas: [] as string[] };
  const tAtual = totAtual.v ?? vazio;
  const tAnt = totAnt.v ?? vazio;
  if (totAtual.erro) avisos.push(`Totais da conta não vieram da API (${totAtual.erro}).`);
  else if (tAtual.falhas.length) avisos.push(`A Meta não deu ${tAtual.falhas.join(", ")} para o período.`);
  if (tAtual.incompletas.length) {
    avisos.push(
      `${tAtual.incompletas.map((m) => NOME_METRICA[m] ?? m).join(", ")}: a Meta não tem esses números para o começo do período, então o total cobre só a parte com dado.`.replace(/^./, (c) => c.toUpperCase()),
    );
  }
  if (tAnt.incompletas.length) {
    avisos.push(
      `Sem comparação para ${tAnt.incompletas.map((m) => NOME_METRICA[m] ?? m).join(", ")}: a Meta não tem esses números para todo o período anterior.`,
    );
  }
  if (sinceAnt < agora - 365 * 86400) {
    avisos.push(
      "O período anterior começa há mais de um ano. A Meta guarda parte das métricas da conta por menos tempo: variações muito grandes podem ser falta de dado antigo, e não crescimento.",
    );
  }
  if (until - since > FATIA) {
    avisos.push(
      "Alcance e contas engajadas: a Meta só tira as repetições dentro de 30 dias, então em períodos maiores as fatias de 30 dias são somadas.",
    );
  }
  if (cliques.erro) avisos.push("Cliques no link da bio não vieram da API.");
  if (alcanceDia.erro) avisos.push(`Alcance dia a dia não veio da API (${alcanceDia.erro}): a evolução usa as visualizações dos posts.`);
  if (midias.erro) avisos.push(`Posts não vieram da API (${midias.erro}).`);

  /* -------------------------------- posts -------------------------------- */
  const todas = midias.v?.midias ?? [];
  const temAnterior = !!midias.v?.anteriorCompleto;
  if (midias.v && !midias.v.atualCompleto) {
    avisos.push(
      "Posts: a conta tem posts demais para ler a tempo neste período; entraram só os mais recentes. Escolha um período menor para ver todos.",
    );
  } else if (midias.v && !temAnterior) {
    avisos.push("Posts do período anterior não deram tempo de ler: contagens e médias por post ficam sem comparação.");
  }
  const noAtual = todas.filter((m) => m.timestamp && new Date(m.timestamp) >= inicio && new Date(m.timestamp) < fim);
  const noAnterior = todas.filter((m) => m.timestamp && new Date(m.timestamp) >= inicioAnt && new Date(m.timestamp) < inicio);
  const { repetidos } = semRepetidos(noAtual);

  const posts: PostPainel[] = noAtual
    .map((m) => ({
      id: m.id,
      data: m.timestamp!,
      formato: formato(m),
      legenda: legendaCurta(m),
      views: metrica(m, "views"),
      interacoes: metrica(m, "total_interactions"),
      curtidas: m.like_count ?? 0,
      comentarios: m.comments_count ?? 0,
      compartilhamentos: metrica(m, "shares"),
      salvos: metrica(m, "saved"),
      imagem: `/api/instagram/midia/${m.id}?projeto=${encodeURIComponent(projectId)}`,
      link: m.permalink,
      repetido: repetidos.includes(m),
      turbinado: (m.boost_ads_list?.data?.length ?? 0) > 0,
    }))
    .sort((a, b) => b.data.localeCompare(a.data));

  const contar = (lista: Media[]) => {
    const f = lista.map(formato);
    const views = lista.reduce((s, m) => s + metrica(m, "views"), 0);
    const inter = lista.reduce((s, m) => s + metrica(m, "total_interactions"), 0);
    const reels = lista.filter((m) => formato(m) === "Reels");
    return {
      posts: lista.length,
      reels: reels.length,
      carrosseis: f.filter((x) => x === "Carrossel").length,
      fotos: f.filter((x) => x === "Foto" || x === "Vídeo").length,
      views,
      inter,
      mediaViewPost: media(views, lista.length),
      mediaInterPost: media(inter, lista.length),
      mediaViewReels: media(reels.reduce((s, m) => s + metrica(m, "views"), 0), reels.length),
      curtidas: lista.reduce((s, m) => s + (m.like_count ?? 0), 0),
      comentarios: lista.reduce((s, m) => s + (m.comments_count ?? 0), 0),
      shares: lista.reduce((s, m) => s + metrica(m, "shares"), 0),
      saved: lista.reduce((s, m) => s + metrica(m, "saved"), 0),
    };
  };
  const turbinados = posts.filter((p) => p.turbinado).length;
  if (midias.v && !midias.v.marcaTurbinado && posts.length) {
    avisos.push(
      "A Meta não deixou ver quais posts tiveram anúncio. Se algum foi turbinado, o número dele na tabela é só a parte orgânica.",
    );
  } else if (turbinados) {
    avisos.push(
      `${turbinados === 1 ? "1 post do período teve anúncio" : `${turbinados} posts do período tiveram anúncio`}: na tabela, os números de cada post são só a parte orgânica. As visualizações pagas entram no total da conta, em "Anúncios" na divisão por tipo.`,
    );
  }

  const pa = contar(noAtual);
  const pb = contar(noAnterior);
  // Lista cortada pelo prazo: contagens e médias sairiam erradas, então ficam em branco.
  const temPosts = !!midias.v?.atualCompleto;
  /** Número do período anterior que sai dos posts: só com o anterior lido inteiro. */
  const doAnterior = <T,>(v: T) => (temPosts && temAnterior ? v : null);

  /* ------------------------------- stories ------------------------------- */
  const stAtual = storiesDb.filter((s) => s.publicadoEm >= inicio);
  const stAnt = storiesDb.filter((s) => s.publicadoEm < inicio);
  const somaSt = (l: typeof storiesDb, k: "views" | "reach" | "respostas" | "interacoes" | "compartilhamentos") =>
    l.reduce((s, x) => s + x[k], 0);
  const coletaDesde = primeiroStory?.publicadoEm ? diaDe(primeiroStory.publicadoEm) : null;
  const conectadaEm = conta.conectadoEm ? diaDe(conta.conectadoEm) : null;
  if (!coletaDesde && conectadaEm && conectadaEm > periodo.ate) {
    avisos.push(
      `Stories: a conta foi conectada ao gestor em ${conectadaEm.split("-").reverse().join("/")}, depois deste período. A API da Meta só dá os números de cada story nas 24 h em que ele fica no ar, então os stories daqui não têm números story a story (no app do Instagram eles continuam aparecendo).`,
    );
  } else if (!coletaDesde) avisos.push("Stories: a coleta automática ainda não guardou nenhum story desta conta.");
  else if (coletaDesde > periodo.de) {
    avisos.push(`Stories: a coleta automática começou em ${coletaDesde.split("-").reverse().join("/")}; antes disso não há números.`);
  }

  /* -------------------------------- Direct ------------------------------- */
  const grupo = (ts: number) => (ts >= since * 1000 && ts < until * 1000 ? "atual" : ts >= sinceAnt * 1000 && ts < since * 1000 ? "anterior" : "fora");
  const resumos = conversas.length ? resumirDirect(conversas, "conta", grupo) : [];
  const dAtual = resumos.find((r) => r.chave === "atual")?.dados ?? null;
  const dAnt = resumos.find((r) => r.chave === "anterior")?.dados ?? null;
  const direct =
    dAtual && dAtual.recebidas + dAtual.enviadas > 0
      ? {
          resumo: { ...dAtual, fonte: "api" as const, completo: !!conta.directDesde && conta.directDesde <= inicio },
          anterior: dAnt
            ? {
                recebidas: dAnt.recebidas,
                enviadas: dAnt.enviadas,
                conversas: dAnt.conversas,
                pessoas: dAnt.pessoas,
                medianaMin: dAnt.respostas.medianaMin,
              }
            : null,
          parcial: !conta.directDesde || conta.directDesde > inicio,
        }
      : null;
  if (direct?.parcial) {
    avisos.push("Direct: parte do período é anterior à coleta contínua, então só as 20 últimas mensagens de cada conversa entram.");
  }

  // Mensagens por dia (só mensagens de verdade: menção em story fica fora, como no relatório).
  const directDia = new Map<string, { recebidas: number; enviadas: number }>();
  for (const c of conversas) {
    for (const m of c.mensagens) {
      if (m.tipo !== "mensagem" || m.ts < since * 1000 || m.ts >= until * 1000) continue;
      const d = diaDe(m.ts);
      const x = directDia.get(d) ?? { recebidas: 0, enviadas: 0 };
      if (m.autor === "conta") x.enviadas++;
      else x.recebidas++;
      directDia.set(d, x);
    }
  }

  /* ------------------------------ seguidores ----------------------------- */
  const hoje = perfil.v?.followers_count ?? null;
  const fimSeg = hoje !== null && depois.v ? hoje - depois.v.saldo : null;
  const inicioSeg = fimSeg !== null && saldo.v ? fimSeg - saldo.v.saldo : null;
  if (saldo.erro) avisos.push(`Saldo de seguidores não veio da API (${saldo.erro}).`);

  /* --------------------------------- KPIs -------------------------------- */
  const ta = tAtual.t;
  // No período anterior, zero é "a Meta não tem": ela guarda parte das métricas
  // de conta por menos tempo e devolve 0 (ou só um pedaço) para datas antigas.
  const tb: Totais = Object.fromEntries(
    Object.entries(tAnt.t).filter(([m, v]) => v > 0 && !tAnt.incompletas.includes(m)),
  );
  const par = (atual: number | null | undefined, ant: number | null | undefined): Par => ({
    atual: atual ?? null,
    anterior: ant ?? null,
  });
  /**
   * Os dois lados na mesma base: com a métrica de conta, ela nos dois períodos;
   * sem ela, a soma dos posts nos dois (como no relatório). Nunca conta de um
   * lado e posts do outro — a variação sairia inventada.
   */
  const mesmaBase = (contaAtual: number | undefined, contaAnt: number | undefined, postsAtual: number, postsAnt: number) =>
    contaAtual !== undefined
      ? par(contaAtual, contaAnt)
      : par(temPosts ? postsAtual : null, doAnterior(postsAnt));
  const razao = (a: number | null | undefined, b: number | null | undefined, x = 1) =>
    a !== null && a !== undefined && b ? (a / b) * x : null;

  const pViews = mesmaBase(ta.views, tb.views, pa.views, pb.views);
  const pInter = mesmaBase(ta.total_interactions, tb.total_interactions, pa.inter, pb.inter);
  // Engajamento: contas engajadas ÷ alcance; sem elas, interações ÷ alcance — a mesma conta dos dois lados.
  const pEngaj =
    ta.accounts_engaged !== undefined
      ? par(razao(ta.accounts_engaged, ta.reach, 100), razao(tb.accounts_engaged, tb.reach, 100))
      : par(razao(pInter.atual, ta.reach, 100), razao(pInter.anterior, tb.reach, 100));

  // Sem nenhum seguidor ganho nem perdido no anterior, é falta de dado, não um mês parado.
  const sAnt = saldoAnt.v && (saldoAnt.v.ganhos || saldoAnt.v.perdidos) ? saldoAnt.v : undefined;

  const k = Object.fromEntries(CHAVES_KPI.map((c) => [c, par(null, null)])) as Record<ChaveKpi, Par>;
  Object.assign(k, {
    visualizacoes: pViews,
    alcance: par(ta.reach, tb.reach),
    engajadas: par(ta.accounts_engaged, tb.accounts_engaged),
    interacoes: pInter,
    curtidas: mesmaBase(ta.likes, tb.likes, pa.curtidas, pb.curtidas),
    comentarios: mesmaBase(ta.comments, tb.comments, pa.comentarios, pb.comentarios),
    compartilhamentos: mesmaBase(ta.shares, tb.shares, pa.shares, pb.shares),
    salvos: mesmaBase(ta.saves, tb.saves, pa.saved, pb.saved),
    respostasStories: par(ta.replies, tb.replies),
    cliquesLink: par(cliques.v?.valor, cliquesAnt.v?.valor || null),
    taxaEngajamento: pEngaj,
    frequencia: par(razao(pViews.atual, ta.reach), razao(pViews.anterior, tb.reach)),
    seguidoresFim: par(fimSeg, inicioSeg),
    saldo: par(saldo.v?.saldo, sAnt?.saldo),
    ganhos: par(saldo.v?.ganhos, sAnt?.ganhos),
    perdidos: par(saldo.v?.perdidos, sAnt?.perdidos),
    crescimento: par(
      inicioSeg && saldo.v ? (saldo.v.saldo / inicioSeg) * 100 : null,
      inicioSeg && sAnt && inicioSeg - sAnt.saldo > 0
        ? (sAnt.saldo / (inicioSeg - sAnt.saldo)) * 100
        : null,
    ),
    posts: par(temPosts ? pa.posts : null, doAnterior(pb.posts)),
    reels: par(temPosts ? pa.reels : null, doAnterior(pb.reels)),
    carrosseis: par(temPosts ? pa.carrosseis : null, doAnterior(pb.carrosseis)),
    fotos: par(temPosts ? pa.fotos : null, doAnterior(pb.fotos)),
    mediaViewPost: par(pa.mediaViewPost, doAnterior(pb.mediaViewPost)),
    mediaInterPost: par(pa.mediaInterPost, doAnterior(pb.mediaInterPost)),
    mediaViewReels: par(pa.mediaViewReels, doAnterior(pb.mediaViewReels)),
    stories: par(coletaDesde ? stAtual.length : null, coletaDesde && coletaDesde <= anterior.de ? stAnt.length : null),
    mediaViewStories: par(
      media(somaSt(stAtual, "views"), stAtual.length),
      coletaDesde && coletaDesde <= anterior.de ? media(somaSt(stAnt, "views"), stAnt.length) : null,
    ),
    directRecebidas: par(direct?.resumo.recebidas ?? (conversas.length ? 0 : null), direct?.anterior?.recebidas ?? null),
    directConversas: par(direct?.resumo.conversas ?? (conversas.length ? 0 : null), direct?.anterior?.conversas ?? null),
  } satisfies Partial<Record<ChaveKpi, Par>>);

  /* ------------------------------- evolução ------------------------------ */
  const granularidade = granularidadeDe(dias);
  const serie: PontoSerie[] = faixasDoPeriodo(periodo, granularidade).map((f) => {
    const dentro = (iso: string) => {
      const d = diaDe(iso);
      return d >= f.de && d <= f.ate;
    };
    const ps = noAtual.filter((m) => m.timestamp && dentro(m.timestamp));
    let recebidas = 0;
    let enviadas = 0;
    for (const [d, x] of directDia) {
      if (d >= f.de && d <= f.ate) {
        recebidas += x.recebidas;
        enviadas += x.enviadas;
      }
    }
    return {
      ...f,
      alcance: somaNoIntervalo(alcanceDia.v, f.de, f.ate),
      alcanceAnterior: somaNoIntervalo(alcanceDiaAnt.v, somarDias(f.de, -dias), somarDias(f.ate, -dias)),
      viewsPosts: ps.reduce((s, m) => s + metrica(m, "views"), 0),
      posts: ps.length,
      stories: stAtual.filter((s) => {
        const d = diaDe(s.publicadoEm);
        return d >= f.de && d <= f.ate;
      }).length,
      recebidas,
      enviadas,
      novosSeguidores: somaNoIntervalo(novosDia.v, f.de, f.ate),
    };
  });

  /* ------------------------- conteúdo e comunidade ------------------------ */
  const porPost = resumirPosts(
    noAtual.map((m) => ({
      formato: formato(m),
      timestamp: m.timestamp,
      views: metrica(m, "views"),
      interacoes: metrica(m, "total_interactions"),
    })),
  );
  const formatoTop = porPost.formatos[0]?.rotulo ?? null;

  // Comentários custam uma chamada (ou mais) por post: os 60 posts mais
  // comentados, até o prazo. O que não deu tempo fica de fora com aviso.
  const paraLer = [...noAtual]
    .filter((m) => (m.comments_count ?? 0) > 0)
    .sort((a, b) => (b.comments_count ?? 0) - (a.comments_count ?? 0))
    .slice(0, 60);
  let comunidade: DadosPainel["comunidade"] = null;
  if (paraLer.length) {
    const c = await comentariosComPrazo(cred, paraLer, t0 + PRAZO_COMENTARIOS);
    if (c.lidos) {
      comunidade = { ...resumirComentarios(c.todos, username), postsLidos: c.lidos, postsNoPeriodo: noAtual.length };
      if (c.lidos < paraLer.length) {
        avisos.push(`Comunidade: deu tempo de ler os comentários de ${c.lidos} dos ${paraLer.length} posts mais comentados.`);
      }
    } else {
      avisos.push("Comentários não vieram da API a tempo: a seção de comunidade ficou de fora.");
    }
  }

  const base: Omit<DadosPainel, "leitura"> = {
    periodo,
    anterior,
    dias,
    granularidade,
    conta: { username, seguidoresHoje: hoje, conectadaEm },
    geradoEm: new Date(agoraMs).toISOString(),
    k,
    formatoTop,
    serie,
    viewsPorTipo: Object.entries(porTipo.v?.porDimensao ?? {})
      .map(([rotulo, valor]) => ({ rotulo: rotuloTipoDeView(rotulo), valor }))
      .filter((x) => x.valor > 0)
      .sort((a, b) => b.valor - a.valor),
    formatos: porPost.formatos,
    diasSemana: porPost.dias,
    faixasHorario: porPost.faixas,
    posts,
    stories: {
      total: stAtual.length,
      views: somaSt(stAtual, "views"),
      alcance: somaSt(stAtual, "reach"),
      respostas: somaSt(stAtual, "respostas"),
      interacoes: somaSt(stAtual, "interacoes"),
      compartilhamentos: somaSt(stAtual, "compartilhamentos"),
      coletaDesde,
    },
    audiencia: {
      idades: idades.v ?? [],
      generos: generos.v ?? [],
      cidades: cidades.v ?? [],
      horarios: horas.v ?? [],
    },
    comunidade,
    direct,
    avisos,
  };

  return { ok: true, dados: { ...base, leitura: lerOsNumeros(base) } };
}
