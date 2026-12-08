import { test } from "node:test";
import assert from "node:assert/strict";
import type { AcaoTela, EscalaTela } from "./regras.ts";
import { aplicarFiltros, lerFiltros, montarFinanceiro, montarMapa, monitorPromotoras, resumoDoProjeto } from "./visoes.ts";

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
  leads: 0,
  aceitacao: null,
  observacao: "",
  visto: p.visto ?? null,
  cachePago: p.cachePago ?? null,
  cachePagoPor: p.cachePagoPor ?? null,
  fotos: [],
  ocorrencias: [],
});

const acao = (p: Partial<AcaoTela> = {}): AcaoTela => ({
  id: p.id ?? `a-${Math.random()}`,
  titulo: p.titulo ?? "Estande",
  evento: p.evento ?? null,
  projeto: p.projeto ?? null,
  marca: p.marca ?? null,
  local: "",
  cidade: p.cidade ?? "Uberaba",
  uf: "MG",
  dia: p.dia ?? "2026-12-05",
  inicio: p.inicio === undefined ? "18:00" : p.inicio,
  fim: p.fim ?? "23:00",
  lat: p.lat ?? null,
  lng: p.lng ?? null,
  situacao: p.situacao ?? "aprovada",
  publicoEstimado: null,
  publicoReal: null,
  metaAbordagens: null,
  investimento: p.investimento ?? null,
  descricao: "",
  responsavel: null,
  criadoPor: null,
  exemplo: false,
  escalas: p.escalas ?? [],
  lancamentos: p.lancamentos ?? [],
});

/* 05/12/2026, 19h30 em Brasília (22h30 UTC). */
const AGORA = new Date("2026-12-05T22:30:00Z");

test("filtros: projeto e cidade (sem diferenciar maiúsculas na cidade)", () => {
  const p1 = { id: "p1", nome: "Rodeio" };
  const lista = [acao({ id: "a", projeto: p1, cidade: "UBERABA" }), acao({ id: "b", cidade: "Uberlândia" }), acao({ id: "c", projeto: p1, cidade: "Araxá" })];
  assert.deepEqual(
    aplicarFiltros(lista, lerFiltros({ projeto: "p1" })).map((a) => a.id),
    ["a", "c"],
  );
  assert.deepEqual(
    aplicarFiltros(lista, lerFiltros({ projeto: "p1", cidade: "Uberaba" })).map((a) => a.id),
    ["a"],
  );
});

test("mapa: estado de cada ação do dia e quem está online", () => {
  const d = montarMapa(
    [
      acao({ id: "andamento", escalas: [escala({ nome: "ana", checkin: "2026-12-05T21:05:00Z", visto: "2026-12-05T22:28:00Z" })] }),
      acao({ id: "atrasada", escalas: [escala({ nome: "bia" })] }),
      acao({ id: "aguardando", inicio: "21:00", escalas: [escala({ nome: "cris", visto: "2026-12-05T22:00:00Z" })] }),
      acao({ id: "feita", situacao: "realizada" }),
      acao({ id: "pendente", situacao: "pendente" }),
      acao({ id: "outro-dia", dia: "2026-12-06" }),
    ],
    "2026-12-05",
    AGORA,
  );
  const estado = Object.fromEntries(d.pontos.map((p) => [p.id, p.estado]));
  assert.deepEqual(estado, { andamento: "andamento", atrasada: "atrasada", aguardando: "aguardando", feita: "concluida" });
  assert.equal(d.programadas, 4);
  assert.equal(d.emCampo, 1);
  assert.equal(d.online, 1, "visto há 2 min conta; há 30 min não");
  assert.equal(d.equipe[0].nome, "ana", "quem está em ação vem primeiro");
});

test("mapa: sem ponto cadastrado, usa o primeiro check-in como posição aproximada", () => {
  const d = montarMapa([acao({ escalas: [escala({ checkin: "2026-12-05T21:00:00Z", checkinLat: -19.7, checkinLng: -47.9 })] })], "2026-12-05", AGORA);
  assert.equal(d.pontos[0].aproximado, true);
  assert.equal(d.pontos[0].lat, -19.7);
});

test("financeiro: cachês só de quem fez check-in, pagos e a pagar; pendentes ficam fora", () => {
  const projeto = { id: "p1", nome: "Rodeio" };
  const d = montarFinanceiro([
    acao({
      situacao: "realizada",
      projeto,
      investimento: 100000,
      escalas: [
        escala({ nome: "ana", cache: 20000, checkin: "2026-12-05T21:00:00Z", cachePago: "2026-12-07T12:00:00Z", cachePagoPor: "Admin" }),
        escala({ nome: "bia", cache: 15000, checkin: "2026-12-05T21:00:00Z" }),
        escala({ nome: "cris", cache: 18000 }),
      ],
      lancamentos: [
        { id: "1", tipo: "custo", categoria: "Materiais e brindes", valor: 35000, dia: "2026-12-05", documento: "", descricao: "", criadoPor: null },
        { id: "2", tipo: "retorno", categoria: "Pago pela marca", valor: 100000, dia: "2026-12-05", documento: "", descricao: "", criadoPor: null },
      ],
    }),
    acao({ situacao: "pendente", lancamentos: [{ id: "3", tipo: "custo", categoria: "Transporte", valor: 99999, dia: "2026-12-05", documento: "", descricao: "", criadoPor: null }] }),
  ]);
  assert.equal(d.total.acoes, 1);
  assert.equal(d.total.gasto, 70000);
  assert.equal(d.total.retorno, 100000);
  assert.equal(d.total.resultado, 30000);
  assert.equal(d.cachesTotal, 35000);
  assert.equal(d.cachesPagos, 20000);
  assert.equal(d.caches.length, 2);
  assert.equal(d.caches.find((c) => c.id === "bia")?.aPagar, 15000);
  assert.equal(d.caches.find((c) => c.id === "ana")?.pago, 20000);
  assert.ok(!d.caches.some((c) => c.id === "cris"), "quem não fez check-in não tem cachê");
  assert.deepEqual(d.custosPorCategoria[0], { categoria: "Cachês da equipe (app)", valor: 35000 });
  assert.equal(d.porProjeto[0].nome, "Rodeio");
  assert.equal(d.porProjeto[0].resultado, 30000);
});

test("promotoras: status de hoje e cachês a pagar", () => {
  const ana = escala({ nome: "ana", cache: 20000, checkin: "2026-12-05T21:05:00Z", visto: "2026-12-05T22:29:00Z" });
  const hoje = [acao({ escalas: [ana] }), acao({ escalas: [escala({ nome: "bia" })] })];
  const linhas = monitorPromotoras(
    hoje,
    hoje,
    [
      { id: "ana", nome: "Ana Souza", cidade: "Uberaba", whatsapp: "", cache: 20000, ativa: true, exemplo: false },
      { id: "bia", nome: "Bia Lima", cidade: "Uberaba", whatsapp: "", cache: null, ativa: true, exemplo: false },
      { id: "duda", nome: "Duda Reis", cidade: "Uberaba", whatsapp: "", cache: null, ativa: true, exemplo: false },
    ],
    AGORA,
  );
  const por = Object.fromEntries(linhas.map((l) => [l.id, l]));
  assert.equal(por.ana.hoje.estado, "em_acao");
  assert.equal(por.ana.hoje.online, true);
  assert.equal(por.ana.cachesAPagar, 20000);
  assert.equal(por.bia.hoje.estado, "atrasada");
  assert.equal(por.duda.hoje.estado, "sem_escala");
});

test("projeto: resume ações, próximas e dinheiro", () => {
  const r = resumoDoProjeto(
    [
      acao({ situacao: "realizada", escalas: [escala({ checkin: "2026-12-05T21:05:00Z", abordagens: 120 })] }),
      acao({ situacao: "aprovada", dia: "2026-12-20" }),
      acao({ situacao: "reprovada", dia: "2026-12-21" }),
    ],
    AGORA,
  );
  assert.equal(r.acoes, 2, "reprovada não conta");
  assert.equal(r.realizadas, 1);
  assert.equal(r.proximas, 1);
  assert.equal(r.resultado.abordagens, 120);
  assert.equal(r.pontualidade, 100);
});
