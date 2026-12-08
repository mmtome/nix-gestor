"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronRight, Printer, Undo2 } from "lucide-react";
import { BarrasH, ColunasEmPar, Legenda, SERIE } from "@/components/painel/graficosPainel";
import { marcarCachePago } from "@/actions/ativacao";
import { NOME_TIPO_PIX, inteiro, mostrarDia, pct, periodoPorExtenso, reais, type Pagamento, type Periodo } from "@/lib/ativacao/regras";
import type { CachesDaPessoa, DadosFinanceiro, Filtros, LinhaFinGrupo } from "@/lib/ativacao/visoes";
import { BarraFiltros, BarraPeriodo, BotaoCopiar, BotaoPlanilha, Cartao, DadosPagamento, Erro, Kpi, Secao, Vazio, baixarCsv, reaisCsv, type OpcoesFiltro } from "./pecas";

const reaisInteiros = (v: number) => reais(Math.round(v * 100), true);
const pctCsv = (v: number | null) => (v === null ? "" : v.toFixed(1).replace(".", ","));
const diaHora = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

/** Resultado com sinal: negativo em vermelho, com o sinal escrito (a cor não fala sozinha). */
function Resultado({ v }: { v: number }) {
  return <span className={v < 0 ? "text-[#F2856B]" : v > 0 ? "text-ok" : ""}>{reais(v, true)}</span>;
}

const AGRUPAR = [
  { chave: "marca", rotulo: "Marca" },
  { chave: "evento", rotulo: "Evento" },
  { chave: "projeto", rotulo: "Projeto" },
  { chave: "mes", rotulo: "Mês" },
] as const;
type Agrupar = (typeof AGRUPAR)[number]["chave"];

function TabelaGrupos({ linhas, rotulo }: { linhas: LinhaFinGrupo[]; rotulo: string }) {
  if (!linhas.length) return <Vazio>Nada para mostrar.</Vazio>;
  return (
    <div className="overflow-x-auto rounded-[10px] border border-line">
      <table className="w-full min-w-[880px] text-[12.5px]">
        <thead className="bg-surface text-left text-[11.5px] text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">{rotulo}</th>
            <th className="px-3 py-2 text-right font-medium">Ações</th>
            <th className="px-3 py-2 text-right font-medium">Previsto</th>
            <th className="px-3 py-2 text-right font-medium">Gasto</th>
            <th className="px-3 py-2 text-right font-medium">Retorno</th>
            <th className="px-3 py-2 text-right font-medium">Resultado</th>
            <th className="px-3 py-2 text-right font-medium">Margem</th>
            <th className="px-3 py-2 text-right font-medium">ROI</th>
            <th className="px-3 py-2 text-right font-medium">Custo por abordagem</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {linhas.map((l) => (
            <tr key={l.nome}>
              <td className="px-3 py-2.5 font-medium">{l.nome}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {l.acoes}
                <span className="text-[11px] text-muted"> · {l.realizadas} real.</span>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{reais(l.previsto, true)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{reais(l.gasto, true)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{reais(l.retorno, true)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                <Resultado v={l.resultado} />
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{pct(l.margem, 0)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{pct(l.roi, 0)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{reais(l.custoPorAbordagem)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Caches({ caches, admin, periodo, pagamentos }: { caches: CachesDaPessoa[]; admin: boolean; periodo: Periodo; pagamentos: Record<string, Pagamento> }) {
  const router = useRouter();
  const [aberta, setAberta] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [soAPagar, setSoAPagar] = useState(true);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  const lista = soAPagar ? caches.filter((c) => c.aPagar > 0) : caches;
  const valorDe = new Map(caches.flatMap((c) => c.itens.map((i) => [i.escalaId, i.valor] as const)));
  const totalSel = [...sel].reduce((s, id) => s + (valorDe.get(id) ?? 0), 0);

  function marcar(ids: string[], pago: boolean) {
    setErro("");
    iniciar(async () => {
      const r = await marcarCachePago({ escalaIds: ids, pago });
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      setSel(new Set());
      router.refresh();
    });
  }

  function alternar(id: string) {
    const n = new Set(sel);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSel(n);
  }

  function planilha() {
    // Administrador leva junto como pagar cada pessoa (Pix, titular, CPF/CNPJ, banco).
    const comoPagar = (id: string) => {
      const p = pagamentos[id];
      return p ? [p.pixTipo ? NOME_TIPO_PIX[p.pixTipo] : "", p.pixChave, p.titular, p.documento, p.banco, p.agencia, p.conta] : ["", "", "", "", "", "", ""];
    };
    baixarCsv(
      `caches-equipe-${periodo.de}-a-${periodo.ate}`,
      [
        "Pessoa",
        "Data",
        "Ação",
        "Valor (R$)",
        "Situação",
        "Marcado por",
        ...(admin ? ["Tipo da chave Pix", "Chave Pix", "Titular", "CPF/CNPJ", "Banco", "Agência", "Conta"] : []),
      ],
      caches.flatMap((c) =>
        c.itens.map((i) => [
          c.nome,
          mostrarDia(i.dia),
          i.titulo,
          reaisCsv(i.valor),
          i.pago ? `pago (${diaHora(i.pago)})` : "a pagar",
          i.pagoPor ?? "",
          ...(admin ? comoPagar(c.id) : []),
        ]),
      ),
    );
  }

  return (
    <Secao
      titulo="Cachês da equipe"
      subtitulo={
        admin
          ? "Conta só quem fez check-in no app. Copie o Pix, faça o pagamento e marque como pago: fica registrado quem marcou e quando."
          : "Conta só quem fez check-in no app. Só administradores marcam cachês como pagos."
      }
      acao={
        <div className="flex items-center gap-2 print:hidden">
          <label className="flex items-center gap-1.5 text-[12px] text-muted">
            <input type="checkbox" checked={soAPagar} onChange={(e) => setSoAPagar(e.target.checked)} /> Só quem tem a receber
          </label>
          <BotaoPlanilha onClick={planilha} rotulo="Planilha dos cachês" />
        </div>
      }
    >
      {erro && <Erro>{erro}</Erro>}
      {lista.length ? (
        <ul className="divide-y divide-line rounded-[10px] border border-line">
          {lista.map((c) => {
            const abrir = aberta === c.id;
            const naoPagos = c.itens.filter((i) => !i.pago && i.valor > 0).map((i) => i.escalaId);
            const pg = pagamentos[c.id];
            return (
              <li key={c.id}>
                <div className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-[12.5px]">
                  <button type="button" onClick={() => setAberta(abrir ? null : c.id)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left" aria-expanded={abrir}>
                    {abrir ? <ChevronDown className="h-4 w-4 shrink-0 text-muted" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted" />}
                    <span className="truncate font-medium">{c.nome}</span>
                    <span className="shrink-0 text-[11.5px] text-muted">{c.turnos} turno(s)</span>
                  </button>
                  {admin &&
                    (pg?.pixChave ? (
                      <BotaoCopiar
                        texto={pg.pixChave}
                        rotulo="Pix"
                        titulo={`Copiar o Pix de ${c.nome.split(" ")[0]}${pg.pixTipo ? ` (${NOME_TIPO_PIX[pg.pixTipo]})` : ""}: ${pg.pixChave}`}
                      />
                    ) : (
                      <button type="button" onClick={() => setAberta(c.id)} className="shrink-0 text-[11.5px] text-[#E8B04A] hover:underline print:hidden">
                        sem Pix
                      </button>
                    ))}
                  <span className="w-28 whitespace-nowrap text-right tabular-nums text-muted">total {reais(c.total, true)}</span>
                  <span className={`w-40 whitespace-nowrap text-right tabular-nums ${c.aPagar ? "font-semibold text-[#E8B04A]" : "text-ok"}`}>{c.aPagar ? `${reais(c.aPagar)} a pagar` : "tudo pago"}</span>
                  {admin && (
                    <button type="button" className="btn-ghost px-2 py-1 text-[11.5px] print:hidden" disabled={pendente || !naoPagos.length} onClick={() => marcar(naoPagos, true)}>
                      <Check className="h-3.5 w-3.5" /> Pagar tudo
                    </button>
                  )}
                </div>
                {abrir && (
                  <ul className="border-t border-line bg-surface/50 px-3 py-1.5">
                    {admin && (
                      <li className="border-b border-line pb-2.5 pt-1.5">
                        <DadosPagamento p={pg} nome={c.nome} />
                      </li>
                    )}
                    {c.itens.map((i) => (
                      <li key={i.escalaId} className="flex flex-wrap items-center gap-3 py-1.5 text-[12px]">
                        {admin && !i.pago && i.valor > 0 ? (
                          <input type="checkbox" checked={sel.has(i.escalaId)} onChange={() => alternar(i.escalaId)} aria-label={`Selecionar ${i.titulo}`} />
                        ) : (
                          <span className="w-[13px]" />
                        )}
                        <span className="w-12 tabular-nums text-muted">{mostrarDia(i.dia, true)}</span>
                        <Link href={`/ativacao/acoes/${i.acaoId}`} className="min-w-0 flex-1 truncate hover:text-accent">
                          {i.titulo}
                        </Link>
                        <span className="w-24 text-right tabular-nums">{reais(i.valor)}</span>
                        <span className={`w-44 text-right text-[11.5px] ${i.pago ? "text-ok" : "text-[#E8B04A]"}`}>
                          {i.pago ? `pago em ${diaHora(i.pago)}${i.pagoPor ? ` · ${i.pagoPor.split(" ")[0]}` : ""}` : "a pagar"}
                        </span>
                        {admin && i.pago && (
                          <button type="button" className="text-muted hover:text-text print:hidden" title="Desfazer: voltar para a pagar" disabled={pendente} onClick={() => marcar([i.escalaId], false)}>
                            <Undo2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                    <li className="pt-1 text-[11.5px]">
                      <Link href={`/ativacao/promotoras/${c.id}?de=${periodo.de}&ate=${periodo.ate}`} className="text-accent hover:underline">
                        Ver o perfil de {c.nome.split(" ")[0]} →
                      </Link>
                    </li>
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio>{soAPagar && caches.length ? "Todos os cachês do período estão pagos." : "Nenhum cachê no período: ninguém com cachê fez check-in."}</Vazio>
      )}
      {admin && sel.size > 0 && (
        <div className="sticky bottom-3 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface2 px-4 py-2.5 text-[12.5px] shadow-lg">
          <span>
            {sel.size} cachê(s) selecionado(s) · <strong>{reais(totalSel)}</strong>
          </span>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={() => setSel(new Set())} disabled={pendente}>
              Limpar
            </button>
            <button type="button" className="btn-primary" onClick={() => marcar([...sel], true)} disabled={pendente}>
              <Check className="h-4 w-4" /> {pendente ? "Marcando…" : "Marcar como pagos"}
            </button>
          </div>
        </div>
      )}
    </Secao>
  );
}

export function FinanceiroAtivacao({
  d,
  periodo,
  filtros,
  opcoes,
  admin,
  pagamentos,
}: {
  d: DadosFinanceiro;
  periodo: Periodo;
  filtros: Filtros;
  opcoes: OpcoesFiltro;
  admin: boolean;
  pagamentos: Record<string, Pagamento>;
}) {
  const t = d.total;
  const [agrupar, setAgrupar] = useState<Agrupar>("marca");
  const temFiltro = [filtros.marca, filtros.evento, filtros.projeto, filtros.cidade, filtros.pessoa].some(Boolean);
  const meses = [...d.porMes].reverse();
  const grupos = { marca: d.porMarca, evento: d.porEvento, projeto: d.porProjeto, mes: d.porMes }[agrupar];
  const aPagar = d.cachesTotal - d.cachesPagos;

  function planilha() {
    baixarCsv(
      `financeiro-ativacao-${periodo.de}-a-${periodo.ate}`,
      ["Data", "Ação", "Cidade", "Marca", "Evento", "Projeto", "Situação", "Equipe presente", "Previsto (R$)", "Cachês da equipe (R$)", "Outros custos (R$)", "Gasto total (R$)", "Retorno (R$)", "Resultado (R$)", "ROI (%)"],
      d.acoes.map((a) => [
        mostrarDia(a.dia),
        a.titulo,
        a.cidade,
        a.marca,
        a.evento,
        a.projeto,
        a.situacao.nome,
        a.presentes,
        reaisCsv(a.previsto),
        reaisCsv(a.cachesAutomaticos),
        reaisCsv(a.outrosCustos),
        reaisCsv(a.gasto),
        reaisCsv(a.retorno),
        reaisCsv(a.resultado),
        pctCsv(a.roi),
      ]),
    );
  }

  return (
    <div className="folha-painel mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BarraPeriodo periodo={periodo} />
        <div className="flex gap-2 print:hidden">
          <BotaoPlanilha onClick={planilha} />
          <button type="button" onClick={() => window.print()} className="btn-ghost">
            <Printer className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>
      <div className="mt-3">
        <BarraFiltros opcoes={opcoes} filtros={filtros} />
      </div>

      <h2 className="painel-titulo mt-5 text-[13px] text-muted">
        Financeiro · <span className="text-text">{periodoPorExtenso(periodo)}</span>
        {temFiltro && " · com filtros"}
      </h2>

      {!d.acoes.length ? (
        <div className="mt-4">
          <Vazio>
            Nenhuma ação aprovada, realizada ou cancelada neste período. Os valores entram pelo{" "}
            <Link href="/ativacao/acoes" className="text-accent underline">
              detalhe de cada ação
            </Link>{" "}
            (aba Custos e retorno).
          </Vazio>
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 print:grid-cols-6">
            <Kpi rotulo="Previsto" valor={reais(t.previsto, true)} detalhe="soma dos orçamentos das ações" />
            <Kpi
              rotulo="Gasto"
              valor={reais(t.gasto, true)}
              detalhe={t.previsto > 0 && t.variacao !== null ? (t.variacao > 0 ? `${reais(t.variacao, true)} acima do previsto` : `${reais(-t.variacao, true)} abaixo do previsto`) : "custos + cachês da equipe"}
            />
            <Kpi rotulo="Retorno" valor={reais(t.retorno, true)} detalhe="vendas, patrocínio e outros" />
            <Kpi rotulo="Resultado" valor={reais(t.resultado, true)} cor={t.resultado < 0 ? "#F2856B" : undefined} detalhe={t.resultado < 0 ? "prejuízo: gastou mais do que voltou" : "retorno − gasto"} />
            <Kpi rotulo="Margem" valor={pct(t.margem, 0)} detalhe={`ROI ${pct(t.roi, 0)}`} dica="Margem = resultado ÷ retorno. ROI = (retorno − gasto) ÷ gasto." />
            <Kpi rotulo="Cachês a pagar" valor={reais(aPagar, true)} cor={aPagar ? "#E8B04A" : undefined} detalhe={d.cachesTotal ? `${reais(d.cachesPagos, true)} pagos de ${reais(d.cachesTotal, true)}` : "nenhum no período"} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 print:grid-cols-4">
            <Kpi rotulo="Ações no período" valor={inteiro(t.acoes)} detalhe={`${t.realizadas} realizada(s)`} />
            <Kpi rotulo="Custo por ação" valor={reais(t.custoPorAcao, true)} detalhe="entre as que tiveram gasto" />
            <Kpi rotulo="Custo por pessoa abordada" valor={reais(t.custoPorAbordagem)} detalhe={`${inteiro(t.abordagens)} abordagens`} />
            <Kpi rotulo="Custo por amostra" valor={reais(t.custoPorAmostra)} detalhe={`${inteiro(t.amostras)} amostras ou brindes`} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Cartao titulo="Gasto e retorno por mês" className="lg:col-span-2">
              <Legenda
                itens={[
                  { nome: "Gasto", cor: SERIE[0], tipo: "barra" },
                  { nome: "Retorno", cor: SERIE[2], tipo: "barra" },
                ]}
              />
              <div className="mt-2">
                <ColunasEmPar
                  nomes={["Gasto", "Retorno"]}
                  porQue="por mês"
                  formatar={reaisInteiros}
                  itens={meses.map((m) => ({ rotulo: m.nome, titulo: m.nome, a: m.gasto / 100, b: m.retorno / 100 }))}
                  W={1000}
                  H={240}
                />
              </div>
            </Cartao>
            <Cartao titulo="Para onde foi o dinheiro" nota={reais(t.gasto, true)}>
              {d.custosPorCategoria.length ? (
                <BarrasH
                  itens={d.custosPorCategoria.slice(0, 10).map((c) => ({ rotulo: c.categoria, valor: c.valor, texto: reais(c.valor, true), nota: t.gasto ? pct((c.valor / t.gasto) * 100, 0) : undefined }))}
                />
              ) : (
                <Vazio>Nenhum custo lançado.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="De onde veio o retorno" nota={reais(t.retorno, true)}>
              {d.retornoPorCategoria.length ? (
                <BarrasH
                  cor={SERIE[2]}
                  itens={d.retornoPorCategoria.slice(0, 10).map((c) => ({ rotulo: c.categoria, valor: c.valor, texto: reais(c.valor, true), nota: t.retorno ? pct((c.valor / t.retorno) * 100, 0) : undefined }))}
                />
              ) : (
                <Vazio>Nenhum retorno lançado.</Vazio>
              )}
            </Cartao>
          </div>

          <Secao
            titulo="Resultado agrupado"
            subtitulo="Compare marcas, eventos, projetos do gestor ou meses."
            acao={
              <div className="inline-flex rounded-lg border border-line p-0.5 print:hidden" role="tablist">
                {AGRUPAR.map((g) => (
                  <button
                    key={g.chave}
                    type="button"
                    role="tab"
                    aria-selected={agrupar === g.chave}
                    onClick={() => setAgrupar(g.chave)}
                    className={`rounded-md px-2.5 py-1 text-[12px] ${agrupar === g.chave ? "bg-surface2 text-text" : "text-muted hover:text-text"}`}
                  >
                    {g.rotulo}
                  </button>
                ))}
              </div>
            }
          >
            <TabelaGrupos linhas={grupos} rotulo={AGRUPAR.find((g) => g.chave === agrupar)!.rotulo} />
          </Secao>

          <Secao titulo="Ação por ação" subtitulo="Clique na ação para lançar custos e retorno.">
            <div className="overflow-x-auto rounded-[10px] border border-line">
              <table className="w-full min-w-[1040px] text-[12.5px]">
                <thead className="bg-surface text-left text-[11.5px] text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Data</th>
                    <th className="px-3 py-2 font-medium">Ação</th>
                    <th className="px-3 py-2 font-medium">Situação</th>
                    <th className="px-3 py-2 text-right font-medium">Previsto</th>
                    <th className="px-3 py-2 text-right font-medium">Cachês</th>
                    <th className="px-3 py-2 text-right font-medium">Outros custos</th>
                    <th className="px-3 py-2 text-right font-medium">Retorno</th>
                    <th className="px-3 py-2 text-right font-medium">Resultado</th>
                    <th className="px-3 py-2 text-right font-medium">ROI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {d.acoes.map((a) => (
                    <tr key={a.id} className="align-top">
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{mostrarDia(a.dia, true)}</td>
                      <td className="px-3 py-2.5">
                        <Link href={`/ativacao/acoes/${a.id}`} className="font-medium hover:text-accent">
                          {a.titulo}
                        </Link>
                        <div className="text-[11.5px] text-muted">{[a.marca, a.projeto ?? a.evento, a.cidade].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-full px-2 py-[2px] text-[11px] font-semibold" style={{ color: a.situacao.cor, background: `${a.situacao.cor}1f` }}>
                          {a.situacao.nome}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{reais(a.previsto, true)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {reais(a.cachesAutomaticos, true)}
                        {a.presentes > 0 && <div className="text-[11px] text-muted">{a.presentes} pessoa(s)</div>}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{reais(a.outrosCustos, true)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{reais(a.retorno, true)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <Resultado v={a.resultado} />
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{pct(a.roi, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Secao>

          <Caches caches={d.caches} admin={admin} periodo={periodo} pagamentos={pagamentos} />

          <p className="mt-6 text-[11.5px] leading-relaxed text-faint">
            Entram ações aprovadas, realizadas, não realizadas e canceladas. Gasto = custos lançados + cachê de quem fez check-in no app. Resultado = retorno − gasto. Margem = resultado ÷ retorno. ROI = (retorno −
            gasto) ÷ gasto.
          </p>
        </>
      )}
    </div>
  );
}
