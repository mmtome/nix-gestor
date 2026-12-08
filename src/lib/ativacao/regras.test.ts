import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cnpjValido,
  comandosPossiveis,
  cpfValido,
  erroNaChavePix,
  resumoPagamento,
  distanciaMetros,
  financeiroDaAcao,
  lerCoordenadas,
  lerPeriodoAtiv,
  lerReais,
  montarPainelAtiv,
  pendencias,
  periodoDoPreset,
  pontual,
  rankingPromotoras,
  reais,
  situacaoExibida,
  tituloCidade,
  type AcaoTela,
  type EscalaTela,
} from "./regras.ts";

const escala = (p: Partial<EscalaTela> & { nome?: string } = {}): EscalaTela => ({
  id: p.id ?? `e-${Math.random()}`,
  promotora: p.promotora ?? { id: p.nome ?? "ana", nome: p.nome ?? "Ana Souza" },
  token: "t",
  cache: p.cache ?? null,
  checkin: p.checkin ?? null,
  checkinLat: p.checkinLat ?? null,
  checkinLng: p.checkinLng ?? null,
  checkinPrecisao: p.checkinPrecisao ?? null,
  checkout: p.checkout ?? null,
  abordagens: p.abordagens ?? 0,
  amostras: p.amostras ?? 0,
  vendas: p.vendas ?? 0,
  leads: p.leads ?? 0,
  aceitacao: p.aceitacao ?? null,
  observacao: "",
  visto: p.visto ?? null,
  cachePago: p.cachePago ?? null,
  cachePagoPor: null,
  fotos: p.fotos ?? [],
  ocorrencias: p.ocorrencias ?? [],
});

const acao = (p: Partial<AcaoTela> = {}): AcaoTela => ({
  id: p.id ?? `a-${Math.random()}`,
  titulo: p.titulo ?? "Estande",
  evento: p.evento ?? null,
  projeto: p.projeto ?? null,
  marca: p.marca ?? null,
  local: "",
  cidade: p.cidade ?? "Uberaba",
  uf: p.uf ?? "MG",
  dia: p.dia ?? "2026-12-05",
  inicio: p.inicio === undefined ? "18:00" : p.inicio,
  fim: p.fim ?? "23:00",
  lat: p.lat ?? null,
  lng: p.lng ?? null,
  situacao: p.situacao ?? "realizada",
  publicoEstimado: p.publicoEstimado ?? null,
  publicoReal: p.publicoReal ?? null,
  metaAbordagens: null,
  investimento: p.investimento ?? null,
  descricao: "",
  responsavel: null,
  criadoPor: null,
  exemplo: false,
  escalas: p.escalas ?? [],
  lancamentos: p.lancamentos ?? [],
});

const fotos3 = [
  { id: "1", etapa: "montagem" as const, url: "", em: "" },
  { id: "2", etapa: "acao" as const, url: "", em: "" },
  { id: "3", etapa: "encerramento" as const, url: "", em: "" },
];

test("dinheiro: lê o que a pessoa digita e mostra em reais", () => {
  assert.equal(lerReais("R$ 1.234,56"), 123456);
  assert.equal(lerReais("1234.5"), 123450);
  assert.equal(lerReais("1.500"), 150000);
  assert.equal(lerReais("350"), 35000);
  assert.equal(lerReais(""), null);
  assert.ok(Number.isNaN(lerReais("abc") as number));
  assert.equal(reais(123456).replace(/\s/g, " "), "R$ 1.234,56");
});

test("coordenadas do Google Maps e distância", () => {
  assert.deepEqual(lerCoordenadas("-19.7472, -47.9381"), { lat: -19.7472, lng: -47.9381 });
  assert.equal(lerCoordenadas("rua tal"), null);
  const d = distanciaMetros({ lat: -19.7472, lng: -47.9381 }, { lat: -19.7472, lng: -47.9351 });
  assert.ok(d > 300 && d < 330, `distância ${d}`);
});

test("aprovação: só administrador aprova; cada situação tem seus comandos", () => {
  assert.deepEqual(comandosPossiveis("pendente", false), ["cancelar"]);
  assert.deepEqual(comandosPossiveis("pendente", true).sort(), ["ajuste", "aprovar", "cancelar", "reprovar"]);
  assert.ok(comandosPossiveis("rascunho", false).includes("enviar"));
  assert.ok(comandosPossiveis("aprovada", false).includes("realizar"));
  assert.ok(!comandosPossiveis("realizada", false).includes("desfazer"));
});

test("pontualidade com 10 min de tolerância, em Brasília", () => {
  const a = acao({ dia: "2026-12-05", inicio: "18:00" });
  // 18:10 em Brasília = 21:10 UTC
  assert.equal(pontual(a, { checkin: "2026-12-05T21:10:00Z" }), true);
  assert.equal(pontual(a, { checkin: "2026-12-05T21:11:00Z" }), false);
  assert.equal(pontual(acao({ inicio: null }), { checkin: "2026-12-05T21:00:00Z" }), null);
});

test("situação exibida: aprovada com alguém em campo vira Em andamento", () => {
  const a = acao({ situacao: "aprovada", escalas: [escala({ checkin: "2026-12-05T21:00:00Z" })] });
  assert.equal(situacaoExibida(a).nome, "Em andamento");
  assert.equal(situacaoExibida(acao({ situacao: "aprovada" })).nome, "Aprovada");
});

test("financeiro: custos + cachês de quem trabalhou, retorno e ROI", () => {
  const a = acao({
    investimento: 100000,
    escalas: [escala({ cache: 15000, checkin: "2026-12-05T21:00:00Z" }), escala({ cache: 15000 })],
    lancamentos: [
      { id: "1", tipo: "custo", categoria: "Materiais e brindes", valor: 35000, dia: "2026-12-05", documento: "", descricao: "", criadoPor: null },
      { id: "2", tipo: "retorno", categoria: "Pago pela marca", valor: 100000, dia: "2026-12-05", documento: "", descricao: "", criadoPor: null },
    ],
  });
  const f = financeiroDaAcao(a);
  assert.equal(f.gasto, 50000); // 350 de material + 150 de quem fez check-in
  assert.equal(f.cachesAutomaticos, 15000);
  assert.equal(f.resultado, 50000);
  assert.equal(f.roi, 100);
  assert.equal(f.variacao, -50000);
});

test("período: padrão é o mês inteiro; presets", () => {
  assert.deepEqual(lerPeriodoAtiv(undefined, undefined, "2026-12-08"), { de: "2026-12-01", ate: "2026-12-31" });
  assert.deepEqual(lerPeriodoAtiv("2026-12-20", "2026-12-10", "2026-12-08"), { de: "2026-12-10", ate: "2026-12-20" });
  assert.deepEqual(periodoDoPreset("mes-passado", "2026-01-15"), { de: "2025-12-01", ate: "2025-12-31" });
  assert.deepEqual(periodoDoPreset("prox30", "2026-12-08"), { de: "2026-12-08", ate: "2027-01-06" });
});

test("pendências: aprovação, equipe, atraso, fotos e ocorrência", () => {
  const agora = new Date("2026-12-08T22:30:00Z"); // 19:30 em Brasília
  const lista = pendencias(
    [
      acao({ id: "p", situacao: "pendente", dia: "2026-12-10" }),
      acao({ id: "s", situacao: "aprovada", dia: "2026-12-09", escalas: [] }),
      acao({ id: "t", situacao: "aprovada", dia: "2026-12-08", inicio: "18:00", escalas: [escala({ nome: "Bia Lima" })] }),
      acao({
        id: "f",
        situacao: "realizada",
        dia: "2026-12-06",
        escalas: [
          escala({
            checkin: "2026-12-06T21:00:00Z",
            checkout: "2026-12-07T02:00:00Z",
            fotos: [fotos3[0]],
            ocorrencias: [{ id: "o1", tipo: "Atraso", texto: "ônibus", em: "", tratada: false, tratadaPor: null, resposta: "" }],
          }),
        ],
      }),
      acao({ id: "velha", situacao: "pendente", dia: "2026-10-01" }),
    ],
    agora,
  );
  const tipos = lista.map((p) => `${p.acaoId}:${p.tipo}`);
  assert.ok(tipos.includes("p:Aguardando aprovação"));
  assert.ok(tipos.includes("s:Sem equipe escalada"));
  assert.ok(tipos.includes("t:Atrasada sem check-in"));
  assert.ok(tipos.includes("f:Fotos incompletas"));
  assert.ok(tipos.includes("f:Ocorrência em aberto"));
  assert.ok(!tipos.some((t) => t.startsWith("velha:")), "mais de 30 dias atrás fica de fora");
  assert.equal(lista[0].prioridade, 1);
});

test("painel e ranking: realização, conversão, nota da promotora", () => {
  const agora = new Date("2026-12-08T15:00:00Z");
  const ana = (p: Partial<EscalaTela>) => escala({ nome: "Ana", promotora: { id: "ana", nome: "Ana" }, ...p });
  const bia = (p: Partial<EscalaTela>) => escala({ nome: "Bia", promotora: { id: "bia", nome: "Bia" }, ...p });
  const acoes = [
    acao({
      dia: "2026-12-05",
      cidade: "UBERABA",
      marca: { id: "m", nome: "Marca X" },
      publicoReal: 1000,
      escalas: [
        ana({ checkin: "2026-12-05T21:05:00Z", checkout: "2026-12-06T02:05:00Z", abordagens: 200, vendas: 30, aceitacao: 5, fotos: fotos3 }),
        bia({ checkin: "2026-12-05T21:40:00Z", checkout: "2026-12-06T02:00:00Z", abordagens: 100, vendas: 10, aceitacao: 4 }),
      ],
    }),
    acao({ dia: "2026-12-06", cidade: "Uberaba", situacao: "nao_realizada", escalas: [bia({})] }),
    acao({ dia: "2026-12-07", situacao: "cancelada" }),
    acao({ dia: "2026-12-20", situacao: "aprovada" }),
    acao({ dia: "2026-11-20", situacao: "realizada" }),
  ];
  const d = montarPainelAtiv(acoes, { de: "2026-12-01", ate: "2026-12-31" }, agora);
  assert.equal(d.total, 4);
  assert.equal(d.programadas, 3);
  assert.equal(d.realizadas, 1);
  assert.equal(d.jaPassaram, 2);
  assert.equal(d.taxaRealizacao, 50);
  assert.equal(d.resultado.abordagens, 300);
  assert.equal(d.resultado.conversao, (40 / 300) * 100);
  assert.equal(d.resultado.aceitacao, 4.5);
  assert.equal(d.pontualidade, 50);
  assert.equal(d.porCidade.length, 1, "UBERABA e Uberaba são a mesma cidade");
  assert.equal(d.porCidade[0].nome, "Uberaba/MG");
  assert.equal(d.serie.length, 31);

  const r = rankingPromotoras(acoes, "2026-12-08");
  assert.equal(r[0].nome, "Ana");
  assert.equal(r[0].nota, 100);
  const b = r.find((x) => x.nome === "Bia")!;
  assert.equal(b.escaladas, 2);
  assert.equal(b.presentes, 1);
  assert.equal(b.nota, 20); // presença 1/2 → 20; atrasou → 0; sem fotos → 0
});

test("cidade com grafias diferentes", () => {
  assert.equal(tituloCidade("PATOS DE MINAS"), "Patos de Minas");
  assert.equal(tituloCidade("  uberlândia "), "Uberlândia");
});

test("dados de pagamento: CPF, CNPJ e chave Pix", () => {
  assert.equal(cpfValido("529.982.247-25"), true);
  assert.equal(cpfValido("52998224725"), true);
  assert.equal(cpfValido("529.982.247-26"), false, "dígito errado");
  assert.equal(cpfValido("111.111.111-11"), false, "todos iguais");
  assert.equal(cnpjValido("11.222.333/0001-81"), true);
  assert.equal(cnpjValido("11.222.333/0001-82"), false);
  assert.equal(cnpjValido("12.ABC.345/01DE-35"), true, "CNPJ alfanumérico");
  assert.equal(cnpjValido("12.abc.345/01de-35"), true, "minúsculas");

  assert.equal(erroNaChavePix("cpf", "529.982.247-25"), null);
  assert.match(erroNaChavePix("cpf", "123.456.789-00") ?? "", /CPF/);
  assert.equal(erroNaChavePix("celular", "(34) 99666-7023"), null);
  assert.equal(erroNaChavePix("celular", "+55 34 99666-7023"), null);
  assert.notEqual(erroNaChavePix("celular", "3433221100"), null, "fixo não é celular");
  assert.equal(erroNaChavePix("email", "ana@exemplo.com"), null);
  assert.notEqual(erroNaChavePix("email", "ana@exemplo"), null);
  assert.equal(erroNaChavePix("aleatoria", "123e4567-e89b-12d3-a456-426614174000"), null);
  assert.notEqual(erroNaChavePix("aleatoria", "123e4567"), null);

  const vazio = { pixTipo: "" as const, pixChave: "", banco: "", agencia: "", conta: "" };
  assert.equal(resumoPagamento(vazio), null);
  assert.equal(resumoPagamento({ ...vazio, pixTipo: "cpf", pixChave: "529.982.247-25" }), "Pix CPF · 529.982.247-25");
  assert.equal(resumoPagamento({ ...vazio, banco: "Banco do Brasil", agencia: "1234", conta: "5678-9" }), "Banco do Brasil · ag. 1234 · conta 5678-9");
});
