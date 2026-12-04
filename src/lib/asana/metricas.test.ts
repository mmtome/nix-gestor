import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  atrasoEmHoras,
  classificarEtapa,
  horasPorExtenso,
  mediana,
  montarDadosAsana,
  resumirHistorico,
  tipoDaEtiqueta,
  type EtapaAsana,
  type PecaAsana,
} from "./metricas.ts";

test("etapa pelo nome, com os nomes reais do Asana", () => {
  const casos: [string, string][] = [
    ["DEMANDAR", "Demanda"],
    ["ARTE", "Arte"],
    ["ARTES", "Arte"],
    ["CAPA REELS", "Arte"],
    ["CAPA DESTAQUE", "Arte"],
    ["THUMB YOUTUBE", "Arte"],
    ["ARTE - ALTERAÇÃO 1", "Alteração"],
    ["Arte alteração 2", "Alteração"],
    ["ARTE AJUSTE", "Alteração"],
    ["REELS ALTERAÇÃO", "Alteração"],
    ["ALTERAÇÃO", "Alteração"],
    ["APROVAÇÃO", "Aprovação"],
    ["APROVAÇÃO - ALTERAÇÃO 1", "Aprovação"],
    ["LEGENDA", "Texto"],
    ["COPY", "Texto"],
    ["DESCRIÇÃO YOUTUBE", "Texto"],
    ["REVISÃO COPY", "Revisão"],
    ["REELS", "Vídeo"],
    ["EDIÇÃO", "Vídeo"],
    ["EDIÇÃO STORY 2", "Vídeo"],
    ["VIDEO", "Vídeo"],
    ["PUBLICAÇÃO", "Publicação"],
    ["PUBLICAR STORY 3", "Publicação"],
    ["STORY 2 (NH)", "Publicação"],
    ["PROGRAMAÇÃO", "Publicação"],
    ["SUBIR DESCRIÇÃO NO YOUTUBE", "Publicação"],
    ["ENVIO", "Envio"],
    ["ENVIO ADS", "Envio"],
    ["ADS", "Anúncios"],
    ["TRÁFEGO INTERNO", "Tráfego interno"],
    ["TRAF ALTERAÇÃO 1", "Tráfego interno"],
    ["PRODUÇÃO", "Produção"],
    ["ORÇAMENTO", "Produção"],
    ["ACOMPANHAR", "Outras"],
    ["CRIAR DESTAQUE", "Outras"],
  ];
  for (const [nome, esperado] of casos) assert.equal(classificarEtapa(nome), esperado, nome);
});

test("tipo da peça pela etiqueta", () => {
  assert.equal(tipoDaEtiqueta("STORY "), "Story");
  assert.equal(tipoDaEtiqueta("REELS"), "Reels");
  assert.equal(tipoDaEtiqueta("MATERIAL EXTRA"), "Material extra");
  assert.equal(tipoDaEtiqueta("COMUNICAÇÃO VISUAL"), "Comunicação visual");
});

test("atraso: prazo só com dia vale até o fim do dia em Brasília", () => {
  // 23/11 às 23:30 em Brasília = 24/11 02:30 UTC: ainda no prazo.
  assert.equal(atrasoEmHoras({ prazoDia: "2026-11-23", prazoHora: null, concluidaEm: "2026-11-24T02:30:00Z" }), 0);
  // 24/11 às 11:00 em Brasília: 11 h depois do fim do dia 23.
  const h = atrasoEmHoras({ prazoDia: "2026-11-23", prazoHora: null, concluidaEm: "2026-11-24T14:00:00Z" })!;
  assert.ok(Math.abs(h - 11) < 0.01);
  // Com hora: 15h prazo, publicou 15h15.
  const m = atrasoEmHoras({ prazoDia: "2026-11-20", prazoHora: "2026-11-20T18:00:00Z", concluidaEm: "2026-11-20T18:15:00Z" })!;
  assert.ok(Math.abs(m - 0.25) < 0.001);
  assert.equal(atrasoEmHoras({ prazoDia: null, prazoHora: null, concluidaEm: "2026-11-20T18:15:00Z" }), null);
});

test("histórico: prazo marcado na criação não conta como remarcado", () => {
  const h = resumirHistorico([
    { tipo: "due_date_changed", em: "2026-11-23T14:28:00Z" },
    { tipo: "due_date_changed", em: "2026-11-23T14:29:00Z" },
    { tipo: "due_date_changed", em: "2026-11-24T18:13:00Z" },
    { tipo: "comment_added", em: "2026-11-24T18:36:00Z" },
    { tipo: "attachment_added", em: "2026-11-24T18:36:00Z" },
    { tipo: "marked_incomplete", em: "2026-11-24T19:00:00Z" },
  ]);
  assert.deepEqual(h, { prazoRemarcado: 1, comentarios: 1, anexos: 1, reaberta: 1 });
});

test("mediana e horas por extenso", () => {
  assert.equal(mediana([3, 1, 2]), 2);
  assert.equal(mediana([1, 2, 3, 4]), 2.5);
  assert.equal(mediana([]), null);
  assert.equal(horasPorExtenso(0.5), "30 min");
  assert.equal(horasPorExtenso(5.2), "5 h");
  assert.equal(horasPorExtenso(60), "2,5 dias");
});

const etapa = (nome: string, responsavel: string, concluidaEm: string | null, prazoDia: string): EtapaAsana => ({
  gid: nome + responsavel,
  nome,
  responsavel,
  criadaEm: "2026-11-01T12:00:00Z",
  concluida: !!concluidaEm,
  concluidaEm,
  prazoDia,
  prazoHora: null,
});

const peca = (gid: string, p: Partial<PecaAsana>): PecaAsana => ({
  gid,
  nome: "PEÇA " + gid,
  url: null,
  projeto: "Intercursos UFTM",
  criadaEm: "2026-11-10T12:00:00Z",
  criadaPor: "Marina",
  responsavel: "Yas",
  concluida: true,
  concluidaEm: "2026-11-12T18:00:00Z",
  concluidaPor: "Alessandra",
  prazoDia: "2026-11-12",
  prazoHora: "2026-11-12T21:00:00Z",
  etiquetas: ["STORY"],
  etapas: [],
  historico: null,
  ...p,
});

test("dashboard: peças, artes por pessoa, refação e atrasadas agora", () => {
  const agora = new Date("2026-11-30T15:00:00Z");
  const pecas: PecaAsana[] = [
    peca("1", {
      etapas: [
        etapa("DEMANDAR", "Marina", "2026-11-10T13:00:00Z", "2026-11-10"),
        etapa("ARTE", "Hayra", "2026-11-11T13:00:00Z", "2026-11-11"),
        etapa("ARTE - ALTERAÇÃO 1", "Hayra", "2026-11-12T13:00:00Z", "2026-11-11"), // 1 dia depois
        etapa("APROVAÇÃO", "Duda", "2026-11-12T15:00:00Z", "2026-11-12"),
        etapa("PUBLICAÇÃO", "Alessandra", "2026-11-12T18:00:00Z", "2026-11-12"),
      ],
    }),
    peca("2", {
      etiquetas: ["REELS"],
      concluidaEm: "2026-11-13T23:00:00Z", // depois do prazo das 21h (UTC) do dia 12
      etapas: [
        etapa("REELS", "Gabriel", "2026-11-12T20:00:00Z", "2026-11-12"),
        etapa("ALTERAÇÃO", "Gabriel", "2026-11-13T12:00:00Z", "2026-11-13"),
        etapa("CAPA REELS", "Hayra", "2026-11-12T10:00:00Z", "2026-11-12"),
      ],
    }),
    // Do período anterior.
    peca("3", { concluidaEm: "2026-10-20T12:00:00Z", prazoHora: null, prazoDia: "2026-10-20" }),
    // Aberta, com a arte atrasada há 2 dias.
    peca("4", {
      concluida: false,
      concluidaEm: null,
      prazoDia: "2026-12-02",
      prazoHora: null,
      etapas: [etapa("ARTE", "Hayra", null, "2026-11-28")],
    }),
    // Esquecida: aberta com prazo em agosto.
    peca("5", { concluida: false, concluidaEm: null, prazoDia: "2026-08-01", prazoHora: null, etapas: null }),
  ];

  const d = montarDadosAsana(pecas, { de: "2026-11-01", ate: "2026-11-30" }, { projetos: ["Intercursos UFTM"], agora });

  assert.deepEqual(d.pecas.concluidas, { atual: 2, anterior: 1 });
  assert.equal(d.pecas.noPrazoPct.atual, 50);
  assert.equal(d.pecas.atrasadas, 1);
  assert.equal(d.pecas.esquecidas, 1);
  assert.deepEqual(
    d.pecas.porTipo.map((t) => [t.rotulo, t.valor]),
    [
      ["Story", 1],
      ["Reels", 1],
    ],
  );

  const hayra = d.artes.find((a) => a.nome === "Hayra")!;
  assert.deepEqual([hayra.feitas, hayra.alteracoes, hayra.pecas], [2, 1, 2]);
  const gabriel = d.videos.find((a) => a.nome === "Gabriel")!;
  // "ALTERAÇÃO" sem área no nome vai para a área de quem fez (vídeo).
  assert.deepEqual([gabriel.feitas, gabriel.alteracoes], [1, 1]);

  assert.deepEqual([d.refacao.pecasComArte, d.refacao.pecasComAlteracao, d.refacao.alteracoes], [2, 2, 2]);

  const linhaHayra = d.pessoas.find((p) => p.nome === "Hayra")!;
  assert.equal(linhaHayra.funcao, "Arte");
  assert.equal(linhaHayra.total, 3);
  assert.equal(linhaHayra.atrasadasAgora, 1);
  assert.equal(linhaHayra.comPrazo, 3);
  assert.equal(linhaHayra.noPrazo, 2);

  assert.equal(d.atrasadasAgora.length, 1);
  assert.equal(d.atrasadasAgora[0].pessoa, "Hayra");

  const dem = d.fluxo.find((f) => f.nome.startsWith("Demanda"))!;
  assert.equal(dem.n, 1);
  assert.equal(dem.horas, 24);

  assert.equal(d.serie.reduce((s, x) => s + x.pecas, 0), 2);
  assert.equal(d.mapa.flat().reduce((s, x) => s + x, 0), d.etapas.concluidas);
});

test("tolerância de 15 min e faixas de atraso", async () => {
  const { atrasou, faixasDeAtraso } = await import("./metricas.ts");
  assert.equal(atrasou(0.2), false); // 12 min depois: marcou a tarefa ao postar
  assert.equal(atrasou(0.3), true);
  assert.deepEqual(faixasDeAtraso([0, 0.1, 0.5, 2, 10, 30, 100]), [2, 1, 1, 1, 1, 1]);
});
