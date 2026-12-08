import "server-only";
import { db } from "@/lib/db";
import { BRASILIA_MS, hojeBR, instante, paraData, somarDias, type Situacao } from "./regras";

/* ============================================================================
   Dados de exemplo da aba Ativação: marcas, eventos, equipe e ~40 ações
   fictícias (passadas, de hoje e futuras) para ver o painel funcionando antes
   de cadastrar as reais. Tudo vai com exemplo = true e sai de uma vez no
   "Apagar dados de exemplo". As fotos são desenhos gerados na hora
   (key "exemplo:<etapa>"), nada vai para o armazenamento.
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

const EVENTOS = [
  { nome: "Festa do Peão do Cerrado (exemplo)", cidade: "Uberaba", uf: "MG", de: -40, ate: -25, orcamento: 6_000_000 },
  { nome: "Calourada Integrada (exemplo)", cidade: "Uberlândia", uf: "MG", de: -20, ate: 15, orcamento: 4_500_000 },
  { nome: "Festival de Verão (exemplo)", cidade: "Araxá", uf: "MG", de: 8, ate: 30, orcamento: 3_000_000 },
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

const OCORRENCIAS = [
  ["Atraso", "Cheguei 20 minutos depois por causa do trânsito."],
  ["Falta de material ou produto", "Acabaram os copos antes do fim."],
  ["Sem energia ou espaço", "Tomada longe; usei extensão da organização."],
  ["Público abaixo do esperado", "Choveu no começo e o público demorou a chegar."],
  ["Clima / chuva", "Garoa durante a primeira hora."],
] as const;

export async function gerarDadosDeExemplo(quem: string, token: () => Promise<string>): Promise<number> {
  const s = sorteio(20261208);
  const hoje = hojeBR();
  const agora = Date.now();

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

  let total = 0;
  for (const [k, ev] of EVENTOS.entries()) {
    const evento = eventos[k];
    const doEvento = equipe.filter((p) => p.cidade === ev.cidade || s.chance(0.25));
    const time = doEvento.length >= 3 ? doEvento : equipe;
    for (let d = ev.de; d <= ev.ate; d += s.entre(1, 3)) {
      const dia = somarDias(hoje, d);
      const inicio = s.um(["10:00", "14:00", "18:00", "19:00", "20:00"]);
      const fim = `${String(Math.min(23, Number(inicio.slice(0, 2)) + s.entre(4, 6))).padStart(2, "0")}:00`;
      const marca = s.um(marcas);
      const investimento = s.um([350000, 500000, 800000, 1200000, 1800000]);

      let situacao: Situacao;
      if (d < 0) situacao = s.chance(0.84) ? "realizada" : s.chance(0.5) ? "nao_realizada" : "cancelada";
      else if (d === 0) situacao = "aprovada";
      else situacao = s.um(["aprovada", "aprovada", "aprovada", "pendente", "rascunho", "ajuste"] as const);

      const publicoEstimado = s.entre(5, 60) * 100;
      const equipeDaAcao = situacao === "cancelada" || situacao === "rascunho" ? [] : [...time].sort(() => s.r() - 0.5).slice(0, s.entre(1, 3));

      const escalas = [];
      for (const p of equipeDaAcao) {
        const base = { promotoraId: p.id, token: await token(), cacheCentavos: p.cacheCentavos };
        const trabalhou = situacao === "realizada" || (situacao === "aprovada" && d === 0 && instante(dia, inicio) < agora);
        if (!trabalhou) {
          escalas.push(base);
          continue;
        }
        const atrasoMin = s.chance(0.78) ? s.entre(-25, 8) : s.entre(12, 45);
        const checkin = new Date(instante(dia, inicio) + atrasoMin * 60_000);
        const encerrou = situacao === "realizada";
        const checkout = encerrou ? new Date(instante(dia, fim) + s.entre(-20, 30) * 60_000) : null;
        const abordagens = encerrou ? s.entre(80, 420) : s.entre(10, 60);
        const amostras = Math.round(abordagens * (0.7 + s.r() * 0.25));
        const vendas = Math.round(abordagens * (0.05 + s.r() * 0.2));
        const fotos = encerrou
          ? (["montagem", "acao", "encerramento"] as const).filter((x) => x === "acao" || s.chance(0.93)).map((etapa) => ({ etapa, key: `exemplo:${etapa}` }))
          : [{ etapa: "montagem", key: "exemplo:montagem" }];
        const oc = s.chance(0.18) ? s.um(OCORRENCIAS) : null;
        escalas.push({
          ...base,
          checkinEm: checkin,
          checkinLat: -19.75 + (s.r() - 0.5) * 0.002,
          checkinLng: -47.93 + (s.r() - 0.5) * 0.002,
          checkinPrecisao: s.entre(5, 40),
          checkoutEm: checkout,
          abordagens,
          amostras,
          vendas,
          leads: Math.round(abordagens * s.r() * 0.15),
          aceitacao: encerrou ? s.um([3, 4, 4, 4, 5, 5]) : null,
          observacao: encerrou && s.chance(0.3) ? s.um(["Público muito receptivo.", "Pico de movimento depois das 21h.", "Pediram mais brindes."]) : "",
          fotos: { create: fotos },
          ocorrencias: oc
            ? { create: [{ tipo: oc[0], texto: oc[1], ...(s.chance(0.6) ? { tratadaEm: new Date(checkin.getTime() + 3 * 3600_000), tratadaPor: quem, resposta: "Resolvido no local." } : {}) }] }
            : undefined,
        });
      }

      const realizada = situacao === "realizada";
      const lancamentos = realizada
        ? [
            { tipo: "custo", categoria: "Materiais e brindes", valorCentavos: s.entre(40, 160) * 1000, descricao: "Copos, brindes e adesivos" },
            { tipo: "custo", categoria: "Estrutura e locação", valorCentavos: s.entre(80, 400) * 1000, descricao: "Estande e tenda" },
            { tipo: "custo", categoria: "Transporte", valorCentavos: s.entre(10, 60) * 1000, descricao: "Frete do material" },
            { tipo: "retorno", categoria: "Pago pela marca", valorCentavos: Math.round(investimento * (0.9 + s.r() * 0.6)), descricao: "Cota da ação" },
          ].map((l) => ({ ...l, data: paraData(dia), criadoPor: quem }))
        : [];

      const historico = [{ quem, oque: "Criou a ação (exemplo)", em: new Date(Date.parse(`${somarDias(dia, -12)}T15:00:00Z`)) }];
      if (!["rascunho"].includes(situacao)) {
        historico.push({ quem, oque: "Enviou para aprovação", em: new Date(Date.parse(`${somarDias(dia, -10)}T15:00:00Z`)) });
      }
      if (["aprovada", "realizada", "nao_realizada", "cancelada"].includes(situacao)) {
        historico.push({ quem, oque: "Aprovou", em: new Date(Date.parse(`${somarDias(dia, -9)}T15:00:00Z`)) });
      }
      if (situacao === "realizada" || situacao === "nao_realizada" || situacao === "cancelada") {
        historico.push({ quem, oque: situacao === "realizada" ? "Marcou como realizada" : situacao === "cancelada" ? "Cancelou" : "Marcou como não realizada", em: new Date(Math.min(agora, Date.parse(`${dia}T23:59:00Z`) + BRASILIA_MS)) });
      }

      await db.ativAcao.create({
        data: {
          titulo: s.um(LOCAIS[ev.nome]),
          eventoId: evento.id,
          marcaId: marca.id,
          local: ev.nome.replace(" (exemplo)", ""),
          cidade: ev.cidade,
          uf: ev.uf,
          data: paraData(dia),
          inicio,
          fim,
          lat: -19.75,
          lng: -47.93,
          situacao,
          publicoEstimado,
          publicoReal: realizada ? Math.round(publicoEstimado * (0.7 + s.r() * 0.6)) : null,
          metaAbordagens: s.entre(2, 6) * 100,
          investimentoCentavos: investimento,
          descricao: "Ação fictícia para demonstrar o painel. Apague em Cadastros › Dados de exemplo.",
          criadoPor: quem,
          exemplo: true,
          escalas: { create: escalas },
          lancamentos: { create: lancamentos },
          historico: { create: historico },
        },
      });
      total++;
    }
  }
  return total;
}
