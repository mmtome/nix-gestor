import "server-only";
import { db } from "./db";
import {
  buscar,
  comentariosDosPosts,
  credencialDaConta,
  demografia,
  FATIA,
  formato,
  horariosOnline,
  metrica,
  midiasDoPeriodo,
  saldoDeSeguidores,
  semRepetidos,
  tentar,
  total,
  type Credencial,
  type Media,
} from "./insights";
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
   - stories e Direct guardados no banco pela coleta automática (a Meta apaga
     os stories em 24 h e só entrega as 20 últimas mensagens de cada conversa).

   Nada aqui lança: o que a Meta recusar vira aviso e o resto aparece.
   ========================================================================== */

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
async function totaisDaConta(cred: Credencial, since: number, until: number): Promise<{ t: Totais; falhas: string[] }> {
  const juntas = await tentar(async () => {
    const soma: Totais = {};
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
        soma[k] = (soma[k] ?? 0) + (d.total_value?.value ?? 0);
      }
    }
    return soma;
  });
  if (juntas.v && Object.keys(juntas.v).length) return { t: juntas.v, falhas: [] };

  const uma = await Promise.all(BASICAS.map((m) => tentar(() => total(cred, m, since, until))));
  const t: Totais = {};
  const falhas: string[] = [];
  BASICAS.forEach((m, i) => {
    const r = uma[i];
    if (r.v) t[m] = r.v.valor;
    else falhas.push(m);
  });
  return { t, falhas };
}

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
    select: { username: true, igUserId: true, accessToken: true, directDesde: true },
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

  /* ------------------------------- perfil ------------------------------- */
  const perfil = await tentar(() =>
    buscar<{ followers_count?: number; username?: string }>(`${cred.igUserId}?fields=followers_count,username`, cred),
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
    totaisDaConta(cred, since, until),
    totaisDaConta(cred, sinceAnt, since),
    tentar(() => total(cred, "website_clicks", since, until)),
    tentar(() => total(cred, "website_clicks", sinceAnt, since)),
    tentar(() => saldoDeSeguidores(cred, since, until)),
    tentar(() => saldoDeSeguidores(cred, sinceAnt, since)),
    until < agora - 3600
      ? tentar(() => saldoDeSeguidores(cred, until, agora))
      : Promise.resolve({ v: { ganhos: 0, perdidos: 0, saldo: 0 }, erro: undefined }),
    tentar(() => total(cred, "views", since, until, "media_product_type")),
    tentar(() => serieDiaria(cred, "reach", since, until)),
    tentar(() => serieDiaria(cred, "reach", sinceAnt, since)),
    // A Meta só dá novos seguidores por dia nos últimos 30 dias.
    until > trintaDiasAtras
      ? tentar(() => serieDiaria(cred, "follower_count", Math.max(since, trintaDiasAtras), until))
      : Promise.resolve({ v: undefined, erro: undefined }),
    tentar(() => demografia(cred, "age")),
    tentar(() => demografia(cred, "city")),
    tentar(() => demografia(cred, "gender")),
    tentar(() => horariosOnline(cred)),
    tentar(() => midiasDoPeriodo(cred, inicioAnt, fim)),
    db.storyColetado.findMany({
      where: { projectId, publicadoEm: { gte: inicioAnt, lt: fim } },
      select: { publicadoEm: true, views: true, reach: true, respostas: true, interacoes: true, compartilhamentos: true },
    }),
    db.storyColetado.findFirst({ where: { projectId }, orderBy: { publicadoEm: "asc" }, select: { publicadoEm: true } }),
    conversasGuardadas(projectId, inicioAnt, fim).catch(() => []),
  ]);

  if (totAtual.falhas.length) avisos.push(`A Meta não deu ${totAtual.falhas.join(", ")} para o período.`);
  if (until - since > FATIA) {
    avisos.push(
      "Alcance e contas engajadas: a Meta só tira as repetições dentro de 30 dias, então em períodos maiores as fatias de 30 dias são somadas.",
    );
  }
  if (cliques.erro) avisos.push("Cliques no link da bio não vieram da API.");
  if (alcanceDia.erro) avisos.push(`Alcance dia a dia não veio da API (${alcanceDia.erro}): a evolução usa as visualizações dos posts.`);
  if (midias.erro) avisos.push(`Posts não vieram da API (${midias.erro}).`);

  /* -------------------------------- posts -------------------------------- */
  const todas = midias.v ?? [];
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
  const pa = contar(noAtual);
  const pb = contar(noAnterior);
  const temPosts = !midias.erro;

  /* ------------------------------- stories ------------------------------- */
  const stAtual = storiesDb.filter((s) => s.publicadoEm >= inicio);
  const stAnt = storiesDb.filter((s) => s.publicadoEm < inicio);
  const somaSt = (l: typeof storiesDb, k: "views" | "reach" | "respostas" | "interacoes" | "compartilhamentos") =>
    l.reduce((s, x) => s + x[k], 0);
  const coletaDesde = primeiroStory?.publicadoEm ? diaDe(primeiroStory.publicadoEm) : null;
  if (!coletaDesde) avisos.push("Stories: a coleta automática ainda não guardou nenhum story desta conta.");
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
  const ta = totAtual.t;
  const tb = totAnt.t;
  const ou = (v: number | undefined, alt: number | null) => (v !== undefined ? v : alt);
  const par = (atual: number | null | undefined, ant: number | null | undefined): Par => ({
    atual: atual ?? null,
    anterior: ant ?? null,
  });
  const razao = (a: number | null | undefined, b: number | null | undefined, x = 1) =>
    a !== null && a !== undefined && b ? (a / b) * x : null;

  // Sem a métrica de conta, os totais saem da soma dos posts — como no relatório.
  const views = ou(ta.views, temPosts ? pa.views : null);
  const viewsAnt = ou(tb.views, temPosts ? pb.views : null);
  const inter = ou(ta.total_interactions, temPosts ? pa.inter : null);
  const interAnt = ou(tb.total_interactions, temPosts ? pb.inter : null);
  const engajadas = ta.accounts_engaged ?? null;
  const engajadasAnt = tb.accounts_engaged ?? null;

  const k = Object.fromEntries(CHAVES_KPI.map((c) => [c, par(null, null)])) as Record<ChaveKpi, Par>;
  Object.assign(k, {
    visualizacoes: par(views, viewsAnt),
    alcance: par(ta.reach, tb.reach),
    engajadas: par(engajadas, engajadasAnt),
    interacoes: par(inter, interAnt),
    curtidas: par(ou(ta.likes, temPosts ? pa.curtidas : null), ou(tb.likes, temPosts ? pb.curtidas : null)),
    comentarios: par(ou(ta.comments, temPosts ? pa.comentarios : null), ou(tb.comments, temPosts ? pb.comentarios : null)),
    compartilhamentos: par(ou(ta.shares, temPosts ? pa.shares : null), ou(tb.shares, temPosts ? pb.shares : null)),
    salvos: par(ou(ta.saves, temPosts ? pa.saved : null), ou(tb.saves, temPosts ? pb.saved : null)),
    respostasStories: par(ta.replies, tb.replies),
    cliquesLink: par(cliques.v?.valor, cliquesAnt.v?.valor),
    taxaEngajamento: par(
      razao(engajadas ?? inter, ta.reach, 100),
      razao(engajadasAnt ?? interAnt, tb.reach, 100),
    ),
    frequencia: par(razao(views, ta.reach), razao(viewsAnt, tb.reach)),
    seguidoresFim: par(fimSeg, inicioSeg),
    saldo: par(saldo.v?.saldo, saldoAnt.v?.saldo),
    ganhos: par(saldo.v?.ganhos, saldoAnt.v?.ganhos),
    perdidos: par(saldo.v?.perdidos, saldoAnt.v?.perdidos),
    crescimento: par(
      inicioSeg && saldo.v ? (saldo.v.saldo / inicioSeg) * 100 : null,
      inicioSeg && saldoAnt.v && inicioSeg - saldoAnt.v.saldo > 0
        ? (saldoAnt.v.saldo / (inicioSeg - saldoAnt.v.saldo)) * 100
        : null,
    ),
    posts: par(temPosts ? pa.posts : null, temPosts ? pb.posts : null),
    reels: par(temPosts ? pa.reels : null, temPosts ? pb.reels : null),
    carrosseis: par(temPosts ? pa.carrosseis : null, temPosts ? pb.carrosseis : null),
    fotos: par(temPosts ? pa.fotos : null, temPosts ? pb.fotos : null),
    mediaViewPost: par(pa.mediaViewPost, pb.mediaViewPost),
    mediaInterPost: par(pa.mediaInterPost, pb.mediaInterPost),
    mediaViewReels: par(pa.mediaViewReels, pb.mediaViewReels),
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

  // Comentários custam uma chamada por post: lemos os 60 posts mais comentados.
  const LIMITE_COMENTARIOS = 60;
  const paraLer = [...noAtual].sort((a, b) => (b.comments_count ?? 0) - (a.comments_count ?? 0)).slice(0, LIMITE_COMENTARIOS);
  let comunidade: DadosPainel["comunidade"] = null;
  if (paraLer.some((m) => (m.comments_count ?? 0) > 0)) {
    const c = await tentar(() => comentariosDosPosts(cred, paraLer.filter((m) => (m.comments_count ?? 0) > 0)));
    if (c.v) {
      comunidade = { ...resumirComentarios(c.v, username), postsLidos: paraLer.length, postsNoPeriodo: noAtual.length };
    } else {
      avisos.push(`Comentários não vieram da API (${c.erro}).`);
    }
  }

  const base: Omit<DadosPainel, "leitura"> = {
    periodo,
    anterior,
    dias,
    granularidade,
    conta: { username, seguidoresHoje: hoje },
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
