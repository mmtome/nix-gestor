"use client";

import Link from "next/link";
import { Printer } from "lucide-react";
import { BarrasH, Colunas, ColunasEmPar, Evolucao, Legenda, SERIE, Segmentada } from "@/components/painel/graficosPainel";
import {
  COR_SITUACAO,
  NOME_SITUACAO,
  decimal,
  inteiro,
  mostrarDia,
  nomeAceitacao,
  pct,
  periodoPorExtenso,
  reais,
} from "@/lib/ativacao/regras";
import type { DadosIndicadores, Filtros } from "@/lib/ativacao/visoes";
import { BarraFiltros, BarraPeriodo, BotaoPlanilha, Cartao, Kpi, Secao, Vazio, baixarCsv, reaisCsv, type OpcoesFiltro } from "./pecas";

const UNIDADE = { dia: "por dia", semana: "por semana", mes: "por mês" } as const;
const reaisInteiros = (v: number) => reais(Math.round(v * 100), true);

export function Indicadores({ d, filtros, opcoes, vazio }: { d: DadosIndicadores; filtros: Filtros; opcoes: OpcoesFiltro; vazio: boolean }) {
  const p = d.painel;
  const r = p.resultado;
  const unidade = UNIDADE[d.granularidade];
  const temFiltro = [filtros.marca, filtros.evento, filtros.projeto, filtros.cidade, filtros.pessoa].some(Boolean);

  function planilha() {
    baixarCsv(
      `indicadores-ativacao-${p.periodo.de}-a-${p.periodo.ate}`,
      ["Faixa", "Ações realizadas", "Canceladas ou não realizadas", "Pessoas abordadas", "Vendas (un.)", "Gasto (R$)", "Retorno (R$)"],
      d.serie.map((s, i) => [s.titulo, s.realizadas, s.perdidas, s.abordagens, s.vendas, reaisCsv(d.dinheiroPorFaixa[i]?.gasto), reaisCsv(d.dinheiroPorFaixa[i]?.retorno)]),
    );
  }

  return (
    <div className="folha-painel mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BarraPeriodo periodo={p.periodo} />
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
        Indicadores · <span className="text-text">{periodoPorExtenso(p.periodo)}</span>
        {temFiltro && " · com filtros"}
      </h2>

      {vazio ? (
        <div className="mt-4">
          <Vazio>
            Nenhuma ação neste período. Crie ações em{" "}
            <Link href="/ativacao/acoes" className="text-accent underline">
              Ações e aprovação
            </Link>
            . Antes, cadastre eventos, marcas e equipe em{" "}
            <Link href="/ativacao/cadastros" className="text-accent underline">
              Cadastros
            </Link>
            .
          </Vazio>
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 print:grid-cols-6">
            <Kpi rotulo="Ações realizadas" valor={inteiro(p.realizadas)} cor="#6FDCA5" detalhe={p.taxaRealizacao !== null ? `${pct(p.taxaRealizacao, 0)} das que já passaram` : "nenhuma passou ainda"} />
            <Kpi rotulo="Agendadas" valor={inteiro(d.agendadas)} detalhe="aprovadas, de hoje em diante" />
            <Kpi rotulo="Pessoas abordadas" valor={inteiro(r.abordagens)} detalhe={p.realizadas ? `${inteiro(r.abordagens / p.realizadas)} por ação realizada` : undefined} />
            <Kpi rotulo="Amostras / brindes" valor={inteiro(r.amostras)} detalhe={r.abordagens ? `${pct((r.amostras / r.abordagens) * 100, 0)} das abordagens` : undefined} />
            <Kpi rotulo="Vendas na ação" valor={`${inteiro(r.vendas)} un.`} detalhe={`conversão ${pct(r.conversao)}`} />
            <Kpi rotulo="Aceitação média" valor={r.aceitacao !== null ? decimal(r.aceitacao) : "—"} detalhe={r.aceitacao !== null ? `${nomeAceitacao(r.aceitacao)} (1 a 5)` : "sem notas"} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 print:grid-cols-2">
            <Cartao titulo={`Ações ${unidade}`} nota="Realizadas e perdidas (canceladas ou não realizadas). Passe o mouse para ver os números.">
              <Legenda
                itens={[
                  { nome: "Realizadas", cor: SERIE[0], tipo: "barra" },
                  { nome: "Canceladas ou não realizadas", cor: SERIE[2], tipo: "barra" },
                ]}
              />
              <div className="mt-2">
                <ColunasEmPar
                  nomes={["Realizadas", "Canceladas ou não realizadas"]}
                  porQue={unidade}
                  itens={d.serie.map((s) => ({ rotulo: s.rotulo, titulo: s.titulo, a: s.realizadas, b: s.perdidas }))}
                  W={720}
                  H={240}
                />
              </div>
            </Cartao>
            <Cartao titulo={`Pessoas abordadas ${unidade}`} nota="Nas ações realizadas. A dica mostra as vendas da mesma faixa.">
              {r.abordagens ? (
                <Evolucao
                  id="ind-abordagens"
                  nome="Pessoas abordadas"
                  altura={300}
                  pontos={d.serie.map((s) => ({ rotulo: s.rotulo, titulo: s.titulo, valor: s.abordagens, extras: [{ nome: "Vendas", valor: `${inteiro(s.vendas)} un.` }] }))}
                />
              ) : (
                <Vazio>Sem abordagens registradas no período.</Vazio>
              )}
            </Cartao>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 print:grid-cols-3">
            <Cartao titulo="Funil do resultado" nota="Da abordagem à venda (% sobre as abordagens).">
              {r.abordagens ? (
                <BarrasH
                  maximo={r.abordagens}
                  itens={[
                    { rotulo: "Pessoas abordadas", valor: r.abordagens, texto: inteiro(r.abordagens) },
                    { rotulo: "Amostras distribuídas", valor: r.amostras, texto: inteiro(r.amostras), nota: pct((r.amostras / r.abordagens) * 100) },
                    { rotulo: "Leads / cadastros", valor: r.leads, texto: inteiro(r.leads), nota: pct((r.leads / r.abordagens) * 100) },
                    { rotulo: "Vendas (un.)", valor: r.vendas, texto: inteiro(r.vendas), nota: pct(r.conversao) },
                  ]}
                />
              ) : (
                <Vazio>Sem números de campo ainda.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Situação das ações" nota={`${inteiro(p.total)} ação(ões) do período na agenda.`}>
              {p.total ? (
                <ul className="space-y-2">
                  {p.porSituacao.map(({ situacao, n }) => (
                    <li key={situacao} className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="inline-flex items-center gap-2 text-dim">
                        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COR_SITUACAO[situacao] }} />
                        {NOME_SITUACAO[situacao]}
                      </span>
                      <span className="tabular-nums">
                        <span className="font-semibold">{n}</span> <span className="text-muted">{pct((n / p.total) * 100, 0)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio>Nenhuma ação.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Qualidade da execução" nota="Quanto mais perto de 100%, melhor.">
              <BarrasH
                maximo={100}
                cor={SERIE[2]}
                itens={[
                  { rotulo: "Realizadas sobre as que já passaram", valor: p.taxaRealizacao ?? 0, texto: pct(p.taxaRealizacao, 0) },
                  { rotulo: "Pontualidade (check-in até 10 min)", valor: p.pontualidade ?? 0, texto: pct(p.pontualidade, 0) },
                  { rotulo: "Ações com as 3 fotos", valor: p.fotosCompletas ?? 0, texto: pct(p.fotosCompletas, 0) },
                ]}
              />
            </Cartao>
          </div>

          <Secao titulo="Marcas, eventos, projetos e cidades">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 print:grid-cols-2">
              <Cartao titulo="Pessoas abordadas por marca" nota="A ponta mostra as vendas.">
                {p.porMarca.some((m) => m.abordagens) ? (
                  <BarrasH itens={p.porMarca.slice(0, 8).map((m) => ({ rotulo: m.nome, valor: m.abordagens, texto: inteiro(m.abordagens), nota: `${inteiro(m.vendas)} vendas` }))} />
                ) : (
                  <Vazio>Sem dados.</Vazio>
                )}
              </Cartao>
              <Cartao titulo="Conversão por marca" nota="Vendas ÷ abordagens.">
                {p.porMarca.some((m) => m.conversao !== null) ? (
                  <BarrasH cor={SERIE[1]} itens={p.porMarca.filter((m) => m.conversao !== null).slice(0, 8).map((m) => ({ rotulo: m.nome, valor: m.conversao ?? 0, texto: pct(m.conversao) }))} />
                ) : (
                  <Vazio>Sem dados.</Vazio>
                )}
              </Cartao>
              <Cartao titulo="Abordagens por projeto" nota="Projeto do gestor, pelo evento da ação.">
                {d.porProjeto.length ? (
                  <BarrasH cor={SERIE[2]} itens={d.porProjeto.slice(0, 8).map((x) => ({ rotulo: x.nome, valor: x.abordagens, texto: inteiro(x.abordagens), nota: `${x.realizadas} ação(ões)` }))} />
                ) : (
                  <Vazio>Nenhum evento ligado a projeto.</Vazio>
                )}
              </Cartao>
              <Cartao titulo="Ações por cidade" nota="As 8 cidades com mais ações.">
                {p.porCidade.length ? (
                  <BarrasH cor={SERIE[3]} itens={p.porCidade.slice(0, 8).map((c) => ({ rotulo: c.nome, valor: c.acoes, texto: inteiro(c.acoes), nota: `${c.realizadas} realizada(s)` }))} />
                ) : (
                  <Vazio>Sem cidades.</Vazio>
                )}
              </Cartao>
            </div>
          </Secao>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3 print:grid-cols-3">
            <Cartao titulo="Melhores dias da semana" nota="Abordagens nas realizadas. A dica mostra as vendas.">
              <Colunas
                nome="Pessoas abordadas"
                cor={SERIE[1]}
                W={420}
                H={220}
                itens={d.semana.map((s) => ({ rotulo: s.dia, titulo: s.dia, valor: s.abordagens, extras: [{ nome: "Vendas", valor: `${inteiro(s.vendas)} un.` }, { nome: "Ações", valor: inteiro(s.realizadas) }] }))}
              />
            </Cartao>
            <Cartao titulo="Aceitação do público" nota="Turnos por nota dada pela equipe (1 = ruim, 5 = ótima).">
              {d.aceitacao.some((a) => a.n) ? (
                <Colunas
                  nome="Turnos"
                  cor={SERIE[2]}
                  W={420}
                  H={220}
                  itens={d.aceitacao.map((a) => ({ rotulo: String(a.nota), titulo: `Nota ${a.nota} · ${nomeAceitacao(a.nota)}`, valor: a.n }))}
                />
              ) : (
                <Vazio>Sem notas no período.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Ocorrências por tipo" nota="Registradas pela equipe no app.">
              {p.ocorrencias.length ? (
                <Segmentada
                  partes={
                    p.ocorrencias.length <= 4
                      ? p.ocorrencias.map((o) => ({ rotulo: o.tipo, valor: o.n }))
                      : [...p.ocorrencias.slice(0, 3).map((o) => ({ rotulo: o.tipo, valor: o.n })), { rotulo: "Outras", valor: p.ocorrencias.slice(3).reduce((s, o) => s + o.n, 0) }]
                  }
                />
              ) : (
                <Vazio>Nenhuma ocorrência.</Vazio>
              )}
            </Cartao>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr] print:grid-cols-2">
            <Cartao titulo="Ranking da equipe" nota="Nota de 0 a 100: presença 40, pontualidade 30 e fotos completas 30.">
              {p.promotoras.length ? (
                <BarrasH maximo={100} itens={p.promotoras.slice(0, 10).map((x) => ({ rotulo: x.nome, valor: x.nota, texto: String(x.nota), nota: `${x.presentes}/${x.escaladas}` }))} />
              ) : (
                <Vazio>Ninguém trabalhou no período.</Vazio>
              )}
            </Cartao>
            <Cartao titulo={`Gasto e retorno ${unidade}`} nota="Gasto = custos lançados + cachês de quem fez check-in. Retorno = valores lançados como retorno.">
              {d.dinheiroPorFaixa.some((x) => x.gasto || x.retorno) ? (
                <>
                  <Legenda
                    itens={[
                      { nome: "Gasto", cor: SERIE[0], tipo: "barra" },
                      { nome: "Retorno", cor: SERIE[2], tipo: "barra" },
                    ]}
                  />
                  <div className="mt-2">
                    <ColunasEmPar
                      nomes={["Gasto", "Retorno"]}
                      porQue={unidade}
                      formatar={reaisInteiros}
                      itens={d.dinheiroPorFaixa.map((x) => ({ rotulo: x.rotulo, titulo: x.titulo, a: x.gasto / 100, b: x.retorno / 100 }))}
                      W={720}
                      H={240}
                    />
                  </div>
                  <p className="mt-2 text-[12px] text-dim">
                    No período: gasto <strong className="text-text">{reais(p.financeiro.gasto, true)}</strong> · retorno{" "}
                    <strong className="text-text">{reais(p.financeiro.retorno, true)}</strong> · ROI <strong className="text-text">{pct(p.financeiro.roi)}</strong>
                  </p>
                </>
              ) : (
                <Vazio>Sem valores lançados no período.</Vazio>
              )}
            </Cartao>
          </div>

          <p className="mt-6 text-[11.5px] leading-relaxed text-faint">
            Período de {mostrarDia(p.periodo.de)} a {mostrarDia(p.periodo.ate)}. Realizadas sobre as que já passaram = realizadas ÷ (aprovadas com data até ontem + realizadas + não realizadas). Conversão = vendas ÷
            abordagens. Os números de campo são os que a equipe registrou no app.
          </p>
        </>
      )}
    </div>
  );
}
