/* Período do dashboard de resultados: atalhos, URL, período anterior e faixas do gráfico. */
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { lerPeriodo, periodoAnterior, periodoDoPreset, presetDoPeriodo, faixasDoPeriodo, diasDoPeriodo, periodoPorExtenso, granularidadeDe, diaDe, inicioDoDia } from "./painel.ts";

const hoje = "2026-11-30";
test("atalhos", () => {
  assert.deepEqual(periodoDoPreset("7d", hoje), { de: "2026-11-23", ate: "2026-11-29" });
  assert.deepEqual(periodoDoPreset("30d", hoje), { de: "2026-10-31", ate: "2026-11-29" });
  assert.deepEqual(periodoDoPreset("90d", hoje), { de: "2026-09-01", ate: "2026-11-29" });
  assert.deepEqual(periodoDoPreset("mes", hoje), { de: "2026-11-01", ate: "2026-11-30" });
  assert.deepEqual(periodoDoPreset("mes-passado", hoje), { de: "2026-10-01", ate: "2026-10-31" });
  assert.deepEqual(periodoDoPreset("mes-passado", "2026-01-15"), { de: "2025-12-01", ate: "2025-12-31" });
  assert.deepEqual(periodoDoPreset("ano", hoje), { de: "2026-01-01", ate: "2026-11-30" });
  assert.equal(presetDoPeriodo({ de: "2026-11-23", ate: "2026-11-29" }, hoje), "7d");
  assert.equal(presetDoPeriodo({ de: "2026-11-01", ate: "2026-11-30" }, hoje), "mes");
});
test("ler da URL", () => {
  assert.deepEqual(lerPeriodo(undefined, undefined, hoje).periodo, { de: "2026-10-31", ate: "2026-11-29" });
  assert.deepEqual(lerPeriodo("2026-11-10", "2026-11-01", hoje).periodo, { de: "2026-11-01", ate: "2026-11-10" });
  const f = lerPeriodo("2026-11-10", "2026-12-31", hoje);
  assert.deepEqual(f.periodo, { de: "2026-11-10", ate: "2026-11-30" });
  assert.ok(f.ajuste);
  const longo = lerPeriodo("2023-01-01", "2026-11-30", hoje);
  assert.equal(diasDoPeriodo(longo.periodo), 400);
  assert.deepEqual(lerPeriodo("2026-13-45", "x", hoje).periodo, { de: "2026-10-31", ate: "2026-11-29" });
});
test("anterior do mesmo tamanho", () => {
  assert.deepEqual(periodoAnterior({ de: "2026-11-01", ate: "2026-11-30" }), { de: "2026-10-02", ate: "2026-10-31" });
  assert.deepEqual(periodoAnterior({ de: "2026-11-30", ate: "2026-11-30" }), { de: "2026-11-29", ate: "2026-11-29" });
});
test("faixas", () => {
  const d = faixasDoPeriodo({ de: "2026-11-01", ate: "2026-11-30" });
  assert.equal(d.length, 30);
  assert.equal(d[0].rotulo, "01/11");
  const s = faixasDoPeriodo({ de: "2026-08-01", ate: "2026-11-30" });
  assert.equal(granularidadeDe(122), "semana");
  assert.equal(s.at(-1)!.ate, "2026-11-30");
  assert.equal(s.length, Math.ceil(122 / 7));
  const m = faixasDoPeriodo({ de: "2026-01-15", ate: "2026-11-30" });
  assert.equal(m.length, 11);
  assert.deepEqual([m[0].de, m[0].ate, m[0].rotulo], ["2026-01-15", "2026-01-31", "jan/26"]);
  const vira = faixasDoPeriodo({ de: "2025-12-10", ate: "2026-11-30" });
  assert.equal(vira[1].rotulo, "jan/26");
});
test("textos e fuso", () => {
  assert.equal(periodoPorExtenso({ de: "2026-11-01", ate: "2026-11-30" }), "1 a 30 de novembro de 2026");
  assert.equal(periodoPorExtenso({ de: "2026-10-15", ate: "2026-11-30" }), "15 de outubro a 30 de novembro de 2026");
  assert.equal(periodoPorExtenso({ de: "2025-12-15", ate: "2026-01-30" }), "15 de dezembro de 2025 a 30 de janeiro de 2026");
  assert.equal(inicioDoDia("2026-11-01").toISOString(), "2026-11-01T03:00:00.000Z");
  assert.equal(diaDe("2026-11-01T02:59:00Z"), "2026-10-31");
  assert.equal(diaDe("2026-11-01T03:00:00Z"), "2026-11-01");
});
