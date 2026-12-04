import { strict as assert } from "node:assert";
import { test } from "node:test";
import { conferirDatas, diaDe, diaValido, diasEntre, etiqueta, mostrarDia, normalizar, paraData, situacao } from "./equipamentos.ts";

// 03/12/2026 às 23:30 em Brasília = 04/12 02:30 UTC: o dia tem que ser 03.
const AGORA = new Date("2026-12-04T02:30:00Z");

test("o dia é o de Brasília, não o do UTC", () => {
  assert.equal(diaDe(AGORA), "2026-12-03");
  assert.equal(diaDe(paraData("2026-12-03")), "2026-12-03");
  assert.equal(diaDe(paraData("2026-01-01")), "2026-01-01");
});

test("datas impossíveis são recusadas", () => {
  assert.equal(diaValido("2026-02-31"), false);
  assert.equal(diaValido("2026-2-3"), false);
  assert.equal(diaValido("2028-02-29"), true);
  assert.throws(() => paraData("ontem"));
});

test("mostrar: curto só no ano corrente", () => {
  assert.equal(mostrarDia("2026-12-03", true, AGORA), "03/12");
  assert.equal(mostrarDia("2025-12-03", true, AGORA), "03/12/2025");
  assert.equal(mostrarDia("2026-12-03", false, AGORA), "03/12/2026");
  assert.equal(mostrarDia(null), "—");
});

test("situação: atrasado só depois do dia previsto", () => {
  assert.equal(situacao(null, AGORA), "disponivel");
  assert.equal(situacao({ prevista: null, devolvido: null }, AGORA), "emprestado");
  assert.equal(situacao({ prevista: "2026-12-03", devolvido: null }, AGORA), "emprestado");
  assert.equal(situacao({ prevista: "2026-12-02", devolvido: null }, AGORA), "atrasado");
  assert.equal(situacao({ prevista: "2026-12-02", devolvido: "2026-12-03" }, AGORA), "disponivel");
});

test("conferir datas", () => {
  assert.equal(conferirDatas({ retirada: "2026-12-01", prevista: "2026-12-05", devolvido: null }, AGORA), null);
  assert.match(conferirDatas({ retirada: "2026-12-04", prevista: null, devolvido: null }, AGORA)!, /futuro/);
  assert.match(conferirDatas({ retirada: "2026-12-02", prevista: "2026-12-01", devolvido: null }, AGORA)!, /antes da entrega/);
  assert.match(conferirDatas({ retirada: "2026-12-02", prevista: null, devolvido: "2026-12-01" }, AGORA)!, /antes da entrega/);
  assert.match(conferirDatas({ retirada: "", prevista: null, devolvido: null }, AGORA)!, /Informe/);
});

test("dias entre, etiqueta e busca", () => {
  assert.equal(diasEntre("2026-11-30", "2026-12-03"), 3);
  assert.equal(etiqueta(7), "Nº 07");
  assert.equal(etiqueta(128), "Nº 128");
  assert.equal(normalizar("  Tripé Grande "), "tripe grande");
});
