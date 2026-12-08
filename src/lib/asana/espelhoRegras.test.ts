import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classeDoArquivo,
  comentariosDaHistoria,
  dentroDoEspelho,
  etapaDaSubtarefa,
  lugarNoCalendario,
  nomeSeguro,
  pecaViva,
  prioridadeDeLeitura,
  resumoDaTarefa,
  temMiniatura,
  tipoDaPeca,
  tipoMime,
  type TarefaApi,
} from "./espelhoRegras.ts";

const origem = { gid: "P1", nome: "Intercursos UFTM" };
const tarefa = (x: Partial<TarefaApi> = {}): TarefaApi => ({
  gid: "T1",
  name: "STORY DIÁRIO ",
  notes: "  ",
  permalink_url: "https://app.asana.com/0/P1/T1",
  created_at: "2026-11-30T12:00:00.000Z",
  created_by: { name: "Marina" },
  assignee: { name: "Alessandra" },
  completed: false,
  completed_at: null,
  completed_by: null,
  due_on: "2026-12-02",
  due_at: "2026-12-02T21:00:00.000Z",
  modified_at: "2026-12-01T10:00:00.000Z",
  tags: [{ name: "URGENTE" }, { name: "STORY " }],
  memberships: [
    { project: { gid: "OUTRO" }, section: { name: "Lixo" } },
    { project: { gid: "P1" }, section: { name: "Em produção" } },
  ],
  custom_fields: [{ name: "Formato", display_value: "9:16" }, { name: "Vazio", display_value: null }],
  ...x,
});

test("resumo da tarefa: tipo, seção do projeto certo, prazo em Brasília, campos", () => {
  const r = resumoDaTarefa(tarefa(), origem);
  assert.equal(r.nome, "STORY DIÁRIO");
  assert.equal(r.descricao, null);
  assert.equal(r.tipo, "Story");
  assert.equal(r.secao, "Em produção");
  assert.equal(r.prazoDia, "2026-12-02");
  assert.equal(r.concluidaPor, null);
  assert.deepEqual(r.campos, [{ nome: "Formato", valor: "9:16" }]);
  // 00h30 UTC do dia 3 ainda é dia 2 em Brasília.
  assert.equal(resumoDaTarefa(tarefa({ due_at: "2026-12-03T00:30:00.000Z" }), origem).prazoDia, "2026-12-02");
});

test("a assinatura muda quando a tarefa muda e só então", () => {
  const a = resumoDaTarefa(tarefa(), origem).assinatura;
  assert.equal(resumoDaTarefa(tarefa(), origem).assinatura, a);
  assert.notEqual(resumoDaTarefa(tarefa({ name: "STORY 2" }), origem).assinatura, a);
  assert.notEqual(resumoDaTarefa(tarefa({ modified_at: "2026-12-01T11:00:00.000Z" }), origem).assinatura, a);
});

test("tipo da peça: a etiqueta conhecida vence; sem conhecida, a primeira", () => {
  assert.equal(tipoDaPeca(["URGENTE", "REELS"]), "Reels");
  assert.equal(tipoDaPeca(["MATERIAL EXTRA"]), "Material extra");
  assert.equal(tipoDaPeca(["URGENTE"]), "Urgente");
  assert.equal(tipoDaPeca([]), null);
});

test("escopo do espelho: 2026 em diante", () => {
  const base = { criadaEm: "2025-06-01T12:00:00Z", concluidaEm: null, prazoDia: null, concluida: false };
  assert.equal(dentroDoEspelho({ ...base, concluida: true, concluidaEm: "2026-01-01T03:00:00Z" }), true);
  assert.equal(dentroDoEspelho({ ...base, concluida: true, concluidaEm: "2026-01-01T02:00:00Z" }), false); // 23h do dia 31 em Brasília
  assert.equal(dentroDoEspelho({ ...base, prazoDia: "2025-12-31" }), false); // esquecida em 2025
  assert.equal(dentroDoEspelho({ ...base, prazoDia: "2027-02-01" }), true);
  assert.equal(dentroDoEspelho(base), false); // sem prazo, criada em 2025
  assert.equal(dentroDoEspelho({ ...base, criadaEm: "2026-03-01T12:00:00Z" }), true);
});

test("peça viva e a ordem da releitura", () => {
  const agora = Date.parse("2026-12-08T15:00:00Z");
  const hora = 3600_000;
  const aberta = { concluida: false, concluidaEm: null, prazoDia: "2026-12-10", detalheEm: null };
  assert.equal(pecaViva(aberta, agora), true);
  assert.equal(pecaViva({ ...aberta, prazoDia: "2026-10-01" }, agora), false); // esquecida
  assert.equal(pecaViva({ ...aberta, prazoDia: null }, agora), true);
  assert.equal(pecaViva({ ...aberta, concluida: true, concluidaEm: new Date(agora - 2 * 86400_000) }, agora), true);
  assert.equal(pecaViva({ ...aberta, concluida: true, concluidaEm: new Date(agora - 4 * 86400_000) }, agora), false);

  assert.equal(prioridadeDeLeitura(aberta, agora, 50 * 60_000), 0);
  assert.equal(prioridadeDeLeitura({ ...aberta, detalheEm: new Date(agora - hora) }, agora, 50 * 60_000), 1);
  assert.equal(prioridadeDeLeitura({ ...aberta, detalheEm: new Date(agora - 10 * 60_000) }, agora, 50 * 60_000), null);
  const antiga = { concluida: true, concluidaEm: new Date("2026-03-01T12:00:00Z"), prazoDia: "2026-03-01", detalheEm: null };
  assert.equal(prioridadeDeLeitura(antiga, agora, 50 * 60_000), 2);
  assert.equal(prioridadeDeLeitura({ ...antiga, detalheEm: new Date("2026-03-02") }, agora, 50 * 60_000), null);
});

test("etapas e comentários", () => {
  const e = etapaDaSubtarefa({
    gid: "S1",
    name: "ARTE - ALTERAÇÃO 1",
    assignee: { name: "Hayra" },
    completed: true,
    completed_at: "2026-12-01T18:00:00Z",
    due_on: "2026-12-01",
    due_at: null,
  });
  assert.equal(e.etapa, "Alteração");
  assert.equal(e.prazoDia, "2026-12-01");
  const c = comentariosDaHistoria([
    { type: "system", resource_subtype: "due_date_changed", text: "mudou o prazo", created_at: "2026-12-01T10:00:00Z" },
    { type: "comment", resource_subtype: "comment_added", text: " Aprovado! ", created_at: "2026-12-01T11:00:00Z", created_by: { name: "Duda" } },
    { type: "comment", resource_subtype: "comment_added", text: "   ", created_at: "2026-12-01T12:00:00Z" },
  ]);
  assert.deepEqual(c, [{ autor: "Duda", texto: "Aprovado!", em: "2026-12-01T11:00:00Z" }]);
});

test("arquivos: tipo, classe, miniatura e nome seguro", () => {
  assert.equal(tipoMime("application/octet-stream", "Story Dia 1.PNG"), "image/png");
  assert.equal(tipoMime("video/mp4; charset=binary", "x"), "video/mp4");
  assert.equal(tipoMime(null, "sem-extensao"), "application/octet-stream");
  assert.equal(classeDoArquivo("image/png", "a.png"), "imagem");
  assert.equal(classeDoArquivo(null, "reels final.MOV"), "video");
  assert.equal(classeDoArquivo("application/octet-stream", "roteiro.pdf"), "pdf");
  assert.equal(classeDoArquivo(null, "arte.psd"), "outro");
  assert.equal(temMiniatura("image/png"), true);
  assert.equal(temMiniatura("image/heic"), false);
  assert.equal(nomeSeguro("Capa REELS – versão final (2).PNG"), "capa-reels-versao-final-2.png");
  assert.equal(nomeSeguro("???.mp4"), "arquivo.mp4");
});

test("lugar no calendário: prazo com hora em Brasília, prazo de dia, conclusão, nada", () => {
  assert.deepEqual(lugarNoCalendario({ prazoDia: "2026-12-02", prazoHora: "2026-12-03T00:30:00Z", concluidaEm: null }), {
    dia: "2026-12-02",
    hora: "21:30",
    peloFim: false,
  });
  assert.deepEqual(lugarNoCalendario({ prazoDia: "2026-12-05", prazoHora: null, concluidaEm: null }), {
    dia: "2026-12-05",
    hora: null,
    peloFim: false,
  });
  assert.deepEqual(lugarNoCalendario({ prazoDia: null, prazoHora: null, concluidaEm: new Date("2026-12-04T15:00:00Z") }), {
    dia: "2026-12-04",
    hora: null,
    peloFim: true,
  });
  assert.equal(lugarNoCalendario({ prazoDia: null, prazoHora: null, concluidaEm: null }).dia, null);
});
