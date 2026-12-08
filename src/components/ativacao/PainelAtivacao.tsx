"use client";

import Link from "next/link";
import { Download, Printer } from "lucide-react";
import { BarrasH, Colunas, SERIE } from "@/components/painel/graficosPainel";
import {
  COR_SITUACAO,
  NOME_SITUACAO,
  decimal,
  inteiro,
  nomeAceitacao,
  pct,
  periodoPorExtenso,
  reais,
  type DadosPainelAtiv,
  type LinhaGrupo,
} from "@/lib/ativacao/regras";
import { BarraPeriodo, Cartao, FiltroUrl, Kpi, Secao, Vazio } from "./pecas";

const BOM = "#6FDCA5";
const RUIM = "#F2856B";

type Opcao = { valor: string; rotulo: string };

export function PainelAtivacao({
  d,
  filtros,
  opcoes,
  vazio,
}: {
  d: DadosPainelAtiv;
  filtros: { marca: string; evento: string; cidade: string };
  opcoes: { marcas: Opcao[]; eventos: Opcao[]; cidades: Opcao[] };
  vazio: boolean;
}) {
  const r = d.resultado;
  const f = d.financeiro;
  const unidade = d.granularidade === "dia" ? "por dia" : d.granularidade === "semana" ? "por semana" : "por mês";

  return (
    <div className="folha-painel mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BarraPeriodo periodo={d.periodo} />
        <div className="flex gap-2 print:hidden">
          <a href={`/api/ativacao/exportar?de=${d.periodo.de}&ate=${d.periodo.ate}`} className="btn-ghost">
            <Download className="h-4 w-4" /> Planilha
          </a>
          <button type="button" onClick={() => window.print()} className="btn-ghost">
            <Printer className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 print:hidden">
        <FiltroUrl nome="marca" rotulo="Todas as marcas" opcoes={opcoes.marcas} valor={filtros.marca} />
        <FiltroUrl nome="evento" rotulo="Todos os eventos" opcoes={opcoes.eventos} valor={filtros.evento} />
        <FiltroUrl nome="cidade" rotulo="Todas as cidades" opcoes={opcoes.cidades} valor={filtros.cidade} />
      </div>

      <h2 className="painel-titulo mt-5 text-[13px] text-muted">
        Painel de ações · <span className="text-text">{periodoPorExtenso(d.periodo)}</span>
        {[filtros.marca, filtros.evento, filtros.cidade].some(Boolean) && " · com filtros"}
      </h2>

      {vazio ? (
        <div className="mt-4">
          <Vazio>
            Nenhuma ação neste período. Crie ações em{" "}
            <Link href="/ativacao/acoes" className="text-accent underline">
              Ações
            </Link>{" "}
            ou gere dados de exemplo em{" "}
            <Link href="/ativacao/cadastros" className="text-accent underline">
              Cadastros
            </Link>{" "}
            para ver o painel funcionando.
          </Vazio>
        </div>
      ) : (
        <>
          <Secao titulo="Operação">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              <Kpi rotulo="Ações no período" valor={inteiro(d.total)} detalhe={d.aprovacoes ? `${d.aprovacoes} aguardando aprovação` : `${d.programadas} aprovadas para campo`} />
              <Kpi rotulo="Realizadas" valor={inteiro(d.realizadas)} cor={BOM} detalhe={d.taxaRealizacao !== null ? `${pct(d.taxaRealizacao, 0)} das que já passaram` : "nenhuma passou ainda"} />
              <Kpi
                rotulo="Canceladas ou não realizadas"
                valor={inteiro(d.canceladas + d.naoRealizadas)}
                detalhe={`${pct(d.taxaPerda)} · ${d.canceladas} cancelada(s), ${d.naoRealizadas} não realizada(s)`}
              />
              <Kpi rotulo="Pontualidade" valor={pct(d.pontualidade, 0)} detalhe="check-in até 10 min do início" />
              <Kpi rotulo="Horas em campo" valor={`${inteiro(d.horas)} h`} detalhe={`${d.equipe} pessoa(s) da equipe`} />
              <Kpi
                rotulo="Público nas realizadas"
                valor={inteiro(d.publicoReal)}
                detalhe={d.publicoEstimado ? `estimado ${inteiro(d.publicoEstimado)} (${pct((d.publicoReal / d.publicoEstimado) * 100, 0)})` : undefined}
              />
            </div>
          </Secao>

          <Secao titulo="Resultado em campo" subtitulo="Somado do que a equipe registrou no app.">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              <Kpi rotulo="Pessoas abordadas" valor={inteiro(r.abordagens)} detalhe={d.realizadas ? `${inteiro(r.abordagens / d.realizadas)} por ação` : undefined} />
              <Kpi rotulo="Amostras / brindes" valor={inteiro(r.amostras)} />
              <Kpi rotulo="Vendas na ação" valor={`${inteiro(r.vendas)} un.`} />
              <Kpi rotulo="Conversão" valor={pct(r.conversao)} detalhe="vendas ÷ abordagens" />
              <Kpi rotulo="Leads / cadastros" valor={inteiro(r.leads)} />
              <Kpi rotulo="Aceitação média" valor={r.aceitacao !== null ? decimal(r.aceitacao) : "—"} detalhe={r.aceitacao !== null ? `${nomeAceitacao(r.aceitacao)} (1 a 5)` : undefined} />
            </div>
          </Secao>

          <div className="mt-7 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <Cartao titulo={`Ações realizadas ${unidade}`} nota="Passe o mouse para ver as abordagens de cada barra.">
              {d.realizadas ? (
                <Colunas
                  nome="Ações realizadas"
                  itens={d.serie.map((p) => ({ rotulo: p.rotulo, titulo: p.titulo, valor: p.realizadas, extras: [{ nome: "Abordagens", valor: inteiro(p.abordagens) }] }))}
                  W={720}
                  H={230}
                />
              ) : (
                <Vazio>Nenhuma realizada no período.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Situação das ações" nota="Todas as ações do período.">
              <ul className="space-y-2.5">
                {d.porSituacao.map(({ situacao, n }) => (
                  <li key={situacao}>
                    <div className="mb-1 flex items-center justify-between text-[12.5px]">
                      <span className="inline-flex items-center gap-2 text-dim">
                        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COR_SITUACAO[situacao] }} />
                        {NOME_SITUACAO[situacao]}
                      </span>
                      <span className="tabular-nums">
                        <span className="font-semibold">{n}</span> <span className="text-muted">{pct((n / d.total) * 100, 0)}</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface2">
                      <div className="h-2 rounded-full" style={{ width: `${(n / d.total) * 100}%`, background: COR_SITUACAO[situacao] }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Cartao>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Cartao titulo="Do público à venda" nota="% sobre as pessoas abordadas.">
              {r.abordagens ? (
                <BarrasH
                  maximo={r.abordagens}
                  itens={[
                    { rotulo: "Pessoas abordadas", valor: r.abordagens, texto: inteiro(r.abordagens) },
                    { rotulo: "Amostras / brindes", valor: r.amostras, texto: inteiro(r.amostras), nota: pct((r.amostras / r.abordagens) * 100, 0) },
                    { rotulo: "Leads", valor: r.leads, texto: inteiro(r.leads), nota: pct((r.leads / r.abordagens) * 100, 0) },
                    { rotulo: "Vendas", valor: r.vendas, texto: inteiro(r.vendas), nota: pct(r.conversao) },
                  ]}
                />
              ) : (
                <Vazio>Sem números de campo ainda.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Qualidade da execução" nota="Quanto mais perto de 100%, melhor.">
              <BarrasH
                maximo={100}
                cor={SERIE[2]}
                itens={[
                  { rotulo: "Realizadas sobre as que já passaram", valor: d.taxaRealizacao ?? 0, texto: pct(d.taxaRealizacao, 0) },
                  { rotulo: "Pontualidade (check-in até 10 min)", valor: d.pontualidade ?? 0, texto: pct(d.pontualidade, 0) },
                  { rotulo: "Ações com as 3 fotos", valor: d.fotosCompletas ?? 0, texto: pct(d.fotosCompletas, 0) },
                ]}
              />
            </Cartao>
            <Cartao titulo="Ocorrências por tipo" nota="Registradas pela equipe no app.">
              {d.ocorrencias.length ? (
                <BarrasH cor={SERIE[3]} itens={d.ocorrencias.slice(0, 6).map((o) => ({ rotulo: o.tipo, valor: o.n }))} />
              ) : (
                <Vazio>Nenhuma ocorrência.</Vazio>
              )}
            </Cartao>
          </div>

          <Secao titulo="Resultado por marca, evento e cidade">
            <div className="grid gap-4 xl:grid-cols-1">
              <TabelaGrupo titulo="Marca" linhas={d.porMarca} />
              <TabelaGrupo titulo="Evento" linhas={d.porEvento} />
              <TabelaGrupo titulo="Cidade" linhas={d.porCidade} />
            </div>
          </Secao>

          <Secao titulo="Ranking da equipe" subtitulo="Nota de 0 a 100: presença 40, pontualidade 30 e fotos completas 30. Conta as ações aprovadas que já aconteceram.">
            {d.promotoras.length ? (
              <div className="overflow-x-auto rounded-[10px] border border-line">
                <table className="w-full min-w-[760px] text-[12.5px]">
                  <thead className="bg-surface text-left text-[11.5px] text-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Pessoa</th>
                      <th className="px-3 py-2 text-right font-medium">Presença</th>
                      <th className="px-3 py-2 text-right font-medium">Horas</th>
                      <th className="px-3 py-2 text-right font-medium">Pontualidade</th>
                      <th className="px-3 py-2 text-right font-medium">Abordagens</th>
                      <th className="px-3 py-2 text-right font-medium">Conversão</th>
                      <th className="px-3 py-2 text-right font-medium">Aceitação</th>
                      <th className="px-3 py-2 text-right font-medium">Fotos completas</th>
                      <th className="px-3 py-2 text-right font-medium">Nota</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {d.promotoras.map((p, i) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-muted">{i + 1}</td>
                        <td className="px-3 py-2 font-medium">{p.nome}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {p.presentes}/{p.escaladas}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(p.horas)} h</td>
                        <td className="px-3 py-2 text-right tabular-nums">{pct(p.pontualidade, 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(p.abordagens)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{pct(p.conversao)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{p.aceitacao !== null ? decimal(p.aceitacao) : "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{pct(p.fotos, 0)}</td>
                        <td className="px-3 py-2 text-right">
                          <span className="inline-flex items-center gap-2">
                            <span className="hidden h-1.5 w-14 rounded-full bg-surface2 sm:block">
                              <span className="block h-1.5 rounded-full" style={{ width: `${p.nota}%`, background: p.nota >= 80 ? BOM : p.nota >= 60 ? "#FFAB00" : RUIM }} />
                            </span>
                            <span className="w-7 text-right font-semibold tabular-nums">{p.nota}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Vazio>Sem equipe em ações que já aconteceram.</Vazio>
            )}
          </Secao>

          <div className="mt-7 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <Cartao titulo="Melhores dias da semana" nota="Abordagens nas ações realizadas, por dia da semana.">
              <Colunas
                nome="Abordagens"
                cor={SERIE[1]}
                itens={d.diasDaSemana.map((x) => ({ rotulo: x.dia, valor: x.abordagens, extras: [{ nome: "Ações", valor: inteiro(x.realizadas) }] }))}
                W={520}
                H={210}
              />
            </Cartao>
            <Cartao titulo="Dinheiro do período" nota="Ações não reprovadas. Gasto = custos lançados + cachês de quem fez check-in.">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Mini rotulo="Investimento previsto" valor={reais(f.previsto, true)} />
                <Mini rotulo="Gasto real" valor={reais(f.gasto, true)} />
                <Mini
                  rotulo="Variação"
                  valor={f.variacao === null ? "—" : `${f.variacao > 0 ? "+" : ""}${reais(f.variacao, true)}`}
                  cor={f.variacao === null ? undefined : f.variacao > 0 ? RUIM : BOM}
                />
                <Mini rotulo="Retorno" valor={reais(f.retorno, true)} />
                <Mini rotulo="Resultado" valor={`${f.resultado > 0 ? "+" : ""}${reais(f.resultado, true)}`} cor={f.resultado >= 0 ? BOM : RUIM} />
                <Mini rotulo="ROI" valor={pct(f.roi)} cor={f.roi === null ? undefined : f.roi >= 0 ? BOM : RUIM} />
              </div>
              <p className="mt-3 border-t border-line pt-3 text-[12px] text-dim">
                Custo por pessoa abordada: <span className="font-semibold text-text">{d.custoPorAbordagem !== null ? reais(Math.round(d.custoPorAbordagem)) : "—"}</span>
              </p>
            </Cartao>
          </div>

          <p className="mt-8 text-[11px] leading-relaxed text-faint">
            Realizadas sobre as que já passaram = realizadas ÷ (aprovadas com data até ontem + realizadas + não realizadas). Pontualidade: check-in até 10 min depois do
            início. Horas: do check-in ao check-out (turno aberto não conta). Conversão = vendas ÷ abordagens. ROI = (retorno − gasto) ÷ gasto.
          </p>
        </>
      )}
    </div>
  );
}

function Mini({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted">{rotulo}</div>
      <div className="mt-0.5 text-[16px] font-semibold tabular-nums" style={cor ? { color: cor } : undefined}>
        {valor}
      </div>
    </div>
  );
}

function TabelaGrupo({ titulo, linhas }: { titulo: string; linhas: LinhaGrupo[] }) {
  if (!linhas.length) return null;
  return (
    <div className="overflow-x-auto rounded-[10px] border border-line">
      <table className="w-full min-w-[820px] text-[12.5px]">
        <thead className="bg-surface text-left text-[11.5px] text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">{titulo}</th>
            <th className="px-3 py-2 text-right font-medium">Ações</th>
            <th className="px-3 py-2 text-right font-medium">Realizadas</th>
            <th className="px-3 py-2 text-right font-medium">Público</th>
            <th className="px-3 py-2 text-right font-medium">Abordagens</th>
            <th className="px-3 py-2 text-right font-medium">Vendas</th>
            <th className="px-3 py-2 text-right font-medium">Conversão</th>
            <th className="px-3 py-2 text-right font-medium">Aceitação</th>
            <th className="px-3 py-2 text-right font-medium">Gasto</th>
            <th className="px-3 py-2 text-right font-medium">Retorno</th>
            <th className="px-3 py-2 text-right font-medium">ROI</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {linhas.map((l) => (
            <tr key={l.nome}>
              <td className="max-w-[16rem] truncate px-3 py-2 font-medium" title={l.nome}>
                {l.nome}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{l.acoes}</td>
              <td className="px-3 py-2 text-right tabular-nums">{l.realizadas}</td>
              <td className="px-3 py-2 text-right tabular-nums">{inteiro(l.publico)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{inteiro(l.abordagens)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{inteiro(l.vendas)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{pct(l.conversao)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{l.aceitacao !== null ? decimal(l.aceitacao) : "—"}</td>
              <td className="px-3 py-2 text-right tabular-nums">{reais(l.gasto, true)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{reais(l.retorno, true)}</td>
              <td className="px-3 py-2 text-right tabular-nums" style={{ color: l.roi === null ? undefined : l.roi >= 0 ? BOM : RUIM }}>
                {pct(l.roi)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
