import "server-only";
import { db } from "@/lib/db";
import { BRASILIA_MS, hojeBR, instante, paraData, somarDias, type Situacao } from "./regras";

/* ============================================================================
   Dados de exemplo da aba Ativação: marcas, eventos, equipe e ~45 ações
   fictícias (passadas, de hoje e futuras) para ver as telas funcionando antes
   de cadastrar as reais. Tudo vai com exemplo = true e sai de uma vez no
   "Apagar dados de exemplo". As fotos são desenhos gerados na hora
   (key "exemplo:<etapa>"), nada vai para o armazenamento.

   Os eventos de exemplo ficam ligados a projetos que já existem no gestor
   (pelo nome, quando dá; senão, ao projeto mais recente). As ações de hoje
   são montadas em volta da hora em que o exemplo é gerado, para o mapa
   mostrar uma ação encerrada, duas em andamento, uma atrasada e uma por vir.
   ========================================================================== */

/** Gerador determinístico (mulberry32): o exemplo sai igual toda vez. */
function sorteio(semente: number) {
  let a = semente;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    r,
    entre: (min: number, max: number) => Math.round(min + r() * (max - min)),
    um: <T,>(lista: readonly T[]) => lista[Math.floor(r() * lista.length)],
    chance: (p: number) => r() < p,
  };
}

const MARCAS = [
  { nome: "Cervejaria Serra Alta (exemplo)", contato: "Marketing · (34) 90000-0001" },
  { nome: "Energético Raio (exemplo)", contato: "Trade · (34) 90000-0002" },
  { nome: "Banco Cerrado (exemplo)", contato: "Patrocínios · (34) 90000-0003" },
];

/** Centro aproximado de cada cidade, para o mapa. */
const CENTRO: Record<string, [number, number]> = {
  Uberaba: [-19.7472, -47.9318],
  Uberlândia: [-18.9186, -48.2772],
  Araxá: [-19.5932, -46.9406],
};
/** Desvio de cada local em relação ao centro (graus), para os pontos não caírem um em cima do outro. */
const DESVIO: [number, number][] = [
  [0, 0],
  [0.007, -0.005],
  [-0.006, 0.008],
  [0.009, 0.007],
  [-0.008, -0.006],
];

const EVENTOS = [
  { nome: "Festa do Peão do Cerrado (exemplo)", cidade: "Uberaba", uf: "MG", de: -40, ate: -25, orcamento: 6_000_000, projeto: ["rodeo", "rodeio", "peao"] },
  { nome: "Calourada Integrada (exemplo)", cidade: "Uberlândia", uf: "MG", de: -20, ate: 15, orcamento: 4_500_000, projeto: ["intercurso", "calourada", "universit"] },
  { nome: "Festival de Verão (exemplo)", cidade: "Araxá", uf: "MG", de: 8, ate: 30, orcamento: 3_000_000, projeto: ["oktober", "festival", "verao"] },
];

const EQUIPE = [
  ["Larissa Monteiro", "Uberaba"],
  ["Júlia Cardoso", "Uberaba"],
  ["Mariana Teles", "Uberlândia"],
  ["Rafaela Nunes", "Uberlândia"],
  ["Paula Vieira", "Uberlândia"],
  ["Letícia Prado", "Araxá"],
  ["Bruna Saraiva", "Uberaba"],
  ["Carolina Faria", "Uberlândia"],
] as const;

const LOCAIS: Record<string, string[]> = {
  "Festa do Peão do Cerrado (exemplo)": ["Arena principal — estande", "Camarote patrocinado", "Praça de alimentação", "Entrada do parque"],
  "Calourada Integrada (exemplo)": ["Campus Santa Mônica — gramado", "Festa da atlética", "Interclasses — quadra", "Show de fim de semestre"],
  "Festival de Verão (exemplo)": ["Praça central — palco", "Clube de campo — piscina", "Feira gastronômica"],
};

/**
 * As ações de hoje, em minutos relativos à hora da geração. `pessoas` são
 * posições em EQUIPE. Ficam no evento da Calourada (o único em andamento).
 */
const HOJE = [
  { titulo: "Panfletagem no campus — manhã", ini: -360, fim: -60, estado: "encerrada", pessoas: [2, 3], local: 1 },
  { titulo: "Estande da atlética", ini: -120, fim: 180, estado: "andamento", pessoas: [4, 7], local: 0 },
  { titulo: "Sampling na praça de alimentação", ini: -60, fim: 240, estado: "longe", pessoas: [0], local: 2 },
  { titulo: "Ativação no bar da faculdade", ini: -80, fim: 200, estado: "atrasada", pessoas: [6], local: 3 },
  { titulo: "Esquenta do show", ini: 120, fim: 360, estado: "por_vir", pessoas: [2, 3], local: 4 },
] as const;

const OCORRENCIAS = [
  ["Atraso", "Cheguei 20 minutos depois por causa do trânsito."],
  ["Falta de material ou produto", "Acabaram os copos antes do fim."],
  ["Sem energia ou espaço", "Tomada longe; usei extensão da organização."],
  ["Público abaixo do esperado", "Choveu no começo e o público demorou a chegar."],
  ["Clima / chuva", "Garoa durante a primeira hora."],
] as const;

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** "HH:MM" a partir de minutos do dia, preso entre 00:00 e 23:55 e arredondado a 5 min. */
const hhmm = (min: number) => {
  const m = Math.min(1435, Math.max(0, Math.round(min / 5) * 5));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export async function gerarDadosDeExemplo(quem: string, token: () => Promise<string>): Promise<number> {
  const s = sorteio(20261208);
  const hoje = hojeBR();
  const agora = Date.now();
  const minAgora = Math.floor((((agora - BRASILIA_MS) % 86_400_000) + 86_400_000) % 86_400_000 / 60_000);

  /* Posição de um local e um check-in perto dele (ou longe, para o alerta de distância). */
  const ponto = (cidade: string, local: number): [number, number] => {
    const [lat, lng] = CENTRO[cidade] ?? CENTRO.Uberaba;
    const [dl, dg] = DESVIO[local % DESVIO.length];
    return [lat + dl, lng + dg];
  };
  const checkinEm = ([lat, lng]: [number, number], longe = false) =>
    longe
      ? { checkinLat: lat + 0.007, checkinLng: lng - 0.004, checkinPrecisao: 18 }
      : { checkinLat: lat + (s.r() - 0.5) * 0.0024, checkinLng: lng + (s.r() - 0.5) * 0.0024, checkinPrecisao: s.entre(5, 40) };

  const projetos = await db.project.findMany({ where: { archived: false }, select: { id: true, name: true }, orderBy: { createdAt: "desc" } });
  const projetoDo = (chaves: readonly string[]) => (projetos.find((p) => chaves.some((c) => semAcento(p.name).includes(c))) ?? projetos[0])?.id ?? null;

  const marcas = await Promise.all(MARCAS.map((m) => db.ativMarca.create({ data: { ...m, exemplo: true } })));
  const eventos = await Promise.all(
    EVENTOS.map((e) =>
      db.ativEvento.create({
        data: {
          nome: e.nome,
          cidade: e.cidade,
          uf: e.uf,
          inicio: paraData(somarDias(hoje, e.de)),
          fim: paraData(somarDias(hoje, e.ate)),
          orcamentoCentavos: e.orcamento,
          projectId: projetoDo(e.projeto),
          exemplo: true,
        },
      }),
    ),
  );
  const equipe = await Promise.all(
    EQUIPE.map(([nome, cidade]) =>
      db.ativPromotora.create({
        data: { nome: `${nome} (exemplo)`, cidade, whatsapp: "", cacheCentavos: s.um([15000, 18000, 20000, 25000]), exemplo: true },
      }),
    ),
  );

  const lancamentosDe = (dia: string, investimento: number) =>
    [
      { tipo: "custo", categoria: "Materiais e brindes", valorCentavos: s.entre(40, 160) * 1000, descricao: "Copos, brindes e adesivos" },
      { tipo: "custo", categoria: "Estrutura e locação", valorCentavos: s.entre(80, 400) * 1000, descricao: "Estande e tenda" },
      { tipo: "custo", categoria: "Transporte", valorCentavos: s.entre(10, 60) * 1000, descricao: "Frete do material" },
      { tipo: "retorno", categoria: "Pago pela marca", valorCentavos: Math.round(investimento * (0.9 + s.r() * 0.6)), descricao: "Cota da ação" },
    ].map((l) => ({ ...l, data: paraData(dia), criadoPor: quem }));

  const historicoDe = (dia: string, situacao: Situacao) => {
    const h = [{ quem, oque: "Criou a ação (exemplo)", em: new Date(Date.parse(`${somarDias(dia, -12)}T15:00:00Z`)) }];
    if (situacao !== "rascunho") h.push({ quem, oque: "Enviou para aprovação", em: new Date(Date.parse(`${somarDias(dia, -10)}T15:00:00Z`)) });
    if (["aprovada", "realizada", "nao_realizada", "cancelada"].includes(situacao)) h.push({ quem, oque: "Aprovou", em: new Date(Date.parse(`${somarDias(dia, -9)}T15:00:00Z`)) });
    if (situacao === "realizada" || situacao === "nao_realizada" || situacao === "cancelada") {
      h.push({
        quem,
        oque: situacao === "realizada" ? "Marcou como realizada" : situacao === "cancelada" ? "Cancelou" : "Marcou como não realizada",
        em: new Date(Math.min(agora, Date.parse(`${dia}T23:59:00Z`) + BRASILIA_MS)),
      });
    }
    return h;
  };

  /* Números de um turno de campo (encerrado ou ainda aberto). */
  const numeros = (encerrou: boolean) => {
    const abordagens = encerrou ? s.entre(80, 420) : s.entre(10, 60);
    return {
      abordagens,
      amostras: Math.round(abordagens * (0.7 + s.r() * 0.25)),
      vendas: Math.round(abordagens * (0.05 + s.r() * 0.2)),
      leads: Math.round(abordagens * s.r() * 0.15),
      aceitacao: encerrou ? s.um([3, 4, 4, 4, 5, 5]) : null,
    };
  };

  let total = 0;
  for (const [k, ev] of EVENTOS.entries()) {
    const evento = eventos[k];
    const doEvento = equipe.filter((p) => p.cidade === ev.cidade || s.chance(0.25));
    const time = doEvento.length >= 3 ? doEvento : equipe;
    for (let d = ev.de; d <= ev.ate; d += s.entre(1, 3)) {
      if (d === 0) continue; // as de hoje vêm dos cenários abaixo
      const dia = somarDias(hoje, d);
      const inicio = s.um(["10:00", "14:00", "18:00", "19:00", "20:00"]);
      const fim = `${String(Math.min(23, Number(inicio.slice(0, 2)) + s.entre(4, 6))).padStart(2, "0")}:00`;
      const marca = s.um(marcas);
      const investimento = s.um([350000, 500000, 800000, 1200000, 1800000]);
      const nLocal = s.entre(0, LOCAIS[ev.nome].length - 1);
      const lugar = ponto(ev.cidade, nLocal);

      let situacao: Situacao;
      if (d < 0) situacao = s.chance(0.84) ? "realizada" : s.chance(0.5) ? "nao_realizada" : "cancelada";
      else situacao = s.um(["aprovada", "aprovada", "aprovada", "pendente", "rascunho", "ajuste"] as const);

      const publicoEstimado = s.entre(5, 60) * 100;
      const equipeDaAcao = situacao === "cancelada" || situacao === "rascunho" ? [] : [...time].sort(() => s.r() - 0.5).slice(0, s.entre(1, 3));

      const escalas = [];
      for (const p of equipeDaAcao) {
        const base = { promotoraId: p.id, token: await token(), cacheCentavos: p.cacheCentavos };
        if (situacao !== "realizada") {
          escalas.push(base);
          continue;
        }
        const atrasoMin = s.chance(0.78) ? s.entre(-25, 8) : s.entre(12, 45);
        const checkin = new Date(instante(dia, inicio) + atrasoMin * 60_000);
        const checkout = new Date(instante(dia, fim) + s.entre(-20, 30) * 60_000);
        const fotos = (["montagem", "acao", "encerramento"] as const).filter((x) => x === "acao" || s.chance(0.93)).map((etapa) => ({ etapa, key: `exemplo:${etapa}` }));
        const oc = s.chance(0.18) ? s.um(OCORRENCIAS) : null;
        /* Cachês de mais de uma semana já foram pagos (quase todos); os recentes ficam a pagar. */
        const pago = d < -6 && s.chance(0.85);
        escalas.push({
          ...base,
          checkinEm: checkin,
          ...checkinEm(lugar, s.chance(0.04)),
          checkoutEm: checkout,
          vistoEm: checkout,
          ...numeros(true),
          observacao: s.chance(0.3) ? s.um(["Público muito receptivo.", "Pico de movimento depois das 21h.", "Pediram mais brindes."]) : "",
          ...(pago ? { cachePagoEm: new Date(checkout.getTime() + s.entre(1, 4) * 86_400_000), cachePagoPor: quem } : {}),
          fotos: { create: fotos },
          ocorrencias: oc
            ? { create: [{ tipo: oc[0], texto: oc[1], ...(s.chance(0.6) ? { tratadaEm: new Date(checkin.getTime() + 3 * 3600_000), tratadaPor: quem, resposta: "Resolvido no local." } : {}) }] }
            : undefined,
        });
      }

      const realizada = situacao === "realizada";
      await db.ativAcao.create({
        data: {
          titulo: LOCAIS[ev.nome][nLocal],
          eventoId: evento.id,
          marcaId: marca.id,
          local: ev.nome.replace(" (exemplo)", ""),
          cidade: ev.cidade,
          uf: ev.uf,
          data: paraData(dia),
          inicio,
          fim,
          lat: lugar[0],
          lng: lugar[1],
          situacao,
          publicoEstimado,
          publicoReal: realizada ? Math.round(publicoEstimado * (0.7 + s.r() * 0.6)) : null,
          metaAbordagens: s.entre(2, 6) * 100,
          investimentoCentavos: investimento,
          descricao: "Ação fictícia para demonstrar as telas. Apague em Cadastros › Dados de exemplo.",
          criadoPor: quem,
          exemplo: true,
          escalas: { create: escalas },
          lancamentos: { create: realizada ? lancamentosDe(dia, investimento) : [] },
          historico: { create: historicoDe(dia, situacao) },
        },
      });
      total++;
    }
  }

  /* ---- Hoje: um retrato da operação ao vivo para o mapa e as promotoras ---- */
  const ev = EVENTOS[1];
  for (const c of HOJE) {
    const inicio = hhmm(minAgora + c.ini);
    const fim = hhmm(minAgora + c.fim);
    const lugar = ponto(ev.cidade, c.local);
    const investimento = s.um([500000, 800000, 1200000]);
    const situacao: Situacao = c.estado === "encerrada" ? "realizada" : "aprovada";
    const escalas = [];
    for (const [n, i] of c.pessoas.entries()) {
      const p = equipe[i];
      const base = { promotoraId: p.id, token: await token(), cacheCentavos: p.cacheCentavos };
      if (c.estado === "atrasada") {
        escalas.push(base);
        continue;
      }
      if (c.estado === "por_vir") {
        /* Uma delas já abriu o app hoje, mas não está online agora. */
        escalas.push(n === 0 ? { ...base, vistoEm: new Date(agora - 20 * 60_000) } : base);
        continue;
      }
      const checkin = new Date(Math.min(agora - 60_000, instante(hoje, inicio) + s.entre(-10, 6) * 60_000));
      if (c.estado === "encerrada") {
        const checkout = new Date(Math.min(agora - 60_000, instante(hoje, fim) + s.entre(-5, 10) * 60_000));
        escalas.push({
          ...base,
          checkinEm: checkin,
          ...checkinEm(lugar),
          checkoutEm: checkout,
          vistoEm: checkout,
          ...numeros(true),
          fotos: { create: (["montagem", "acao", "encerramento"] as const).map((etapa) => ({ etapa, key: `exemplo:${etapa}` })) },
        });
        continue;
      }
      /* Em andamento: check-in feito, app aberto (online) — menos a do check-in longe, que fechou o app há 12 min. */
      escalas.push({
        ...base,
        checkinEm: checkin,
        ...checkinEm(lugar, c.estado === "longe"),
        vistoEm: new Date(agora - (c.estado === "longe" ? 12 : s.entre(0, 3)) * 60_000),
        ...numeros(false),
        fotos: { create: (["montagem", "acao"] as const).map((etapa) => ({ etapa, key: `exemplo:${etapa}` })) },
      });
    }
    await db.ativAcao.create({
      data: {
        titulo: c.titulo,
        eventoId: eventos[1].id,
        marcaId: s.um(marcas).id,
        local: ev.nome.replace(" (exemplo)", ""),
        cidade: ev.cidade,
        uf: ev.uf,
        data: paraData(hoje),
        inicio,
        fim,
        lat: lugar[0],
        lng: lugar[1],
        situacao,
        publicoEstimado: s.entre(5, 30) * 100,
        publicoReal: situacao === "realizada" ? s.entre(4, 25) * 100 : null,
        metaAbordagens: s.entre(2, 5) * 100,
        investimentoCentavos: investimento,
        descricao: "Ação fictícia de hoje, montada em volta da hora em que o exemplo foi gerado.",
        criadoPor: quem,
        exemplo: true,
        escalas: { create: escalas },
        lancamentos: { create: situacao === "realizada" ? lancamentosDe(hoje, investimento) : [] },
        historico: { create: historicoDe(hoje, situacao) },
      },
    });
    total++;
  }
  return total;
}
