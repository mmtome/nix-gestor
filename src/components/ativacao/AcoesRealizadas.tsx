"use client";

import Link from "next/link";
import { AlertTriangle, Camera } from "lucide-react";
import { ETAPAS_FOTO, NOME_ETAPA, decimal, horaDe, inteiro, mostrarDia, nomeDiaDaSemana, pct, periodoPorExtenso, type Periodo } from "@/lib/ativacao/regras";
import { FILTROS_REALIZADAS, type Filtros, type LinhaRealizada } from "@/lib/ativacao/visoes";
import { BarraFiltros, BarraPeriodo, BotaoPlanilha, FiltroUrl, Kpi, Vazio, baixarCsv, type OpcoesFiltro } from "./pecas";

function atraso(min: number | null): { texto: string; cor: string } | null {
  if (min === null) return null;
  if (min <= 10) return { texto: min < -1 ? `${-min} min antes` : "no horário", cor: "#6FDCA5" };
  return { texto: `${min} min depois`, cor: min > 60 ? "#F2856B" : "#E8B04A" };
}

export function AcoesRealizadas({ linhas, periodo, filtros, opcoes }: { linhas: LinhaRealizada[]; periodo: Periodo; filtros: Filtros; opcoes: OpcoesFiltro }) {
  const total = linhas.reduce(
    (s, l) => ({
      abordagens: s.abordagens + l.resultado.abordagens,
      vendas: s.vendas + l.resultado.vendas,
      amostras: s.amostras + l.resultado.amostras,
      horas: s.horas + l.horas,
      completas: s.completas + (l.etapas.length === ETAPAS_FOTO.length ? 1 : 0),
      pontuais: s.pontuais + (l.pontual ? 1 : 0),
      comHora: s.comHora + (l.pontual !== null ? 1 : 0),
      abertas: s.abertas + l.abertas,
    }),
    { abordagens: 0, vendas: 0, amostras: 0, horas: 0, completas: 0, pontuais: 0, comHora: 0, abertas: 0 },
  );

  function planilha() {
    baixarCsv(
      `acoes-realizadas-${periodo.de}-a-${periodo.ate}`,
      [
        "Data",
        "Início previsto",
        "Fim previsto",
        "Ação",
        "Local",
        "Cidade",
        "Marca",
        "Evento",
        "Projeto",
        "Situação",
        "Equipe escalada",
        "Presentes",
        "1º check-in",
        "Último check-out",
        "Chegada x início (min)",
        "Horas em campo",
        "Público",
        "Abordagens",
        "Amostras",
        "Vendas",
        "Leads",
        "Conversão (%)",
        "Aceitação (1-5)",
        "Fotos",
        "Etapas com foto",
        "Ocorrências",
        "Ocorrências em aberto",
      ],
      linhas.map((l) => [
        mostrarDia(l.dia),
        l.inicio,
        l.fim,
        l.titulo,
        l.local,
        l.cidade,
        l.marca,
        l.evento,
        l.projeto,
        l.situacao.nome,
        l.equipe.map((e) => e.nome).join(", "),
        l.presentes,
        l.primeiroCheckin ? horaDe(l.primeiroCheckin) : "",
        l.ultimoCheckout ? horaDe(l.ultimoCheckout) : "",
        l.atrasoMin,
        l.horas ? Number(l.horas.toFixed(1)) : "",
        l.publico,
        l.resultado.abordagens,
        l.resultado.amostras,
        l.resultado.vendas,
        l.resultado.leads,
        l.resultado.conversao !== null ? Number(l.resultado.conversao.toFixed(1)) : "",
        l.resultado.aceitacao !== null ? Number(l.resultado.aceitacao.toFixed(1)) : "",
        l.fotos,
        l.etapas.map((x) => NOME_ETAPA[x]).join(", "),
        l.ocorrencias,
        l.abertas,
      ]),
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BarraPeriodo periodo={periodo} />
        <BotaoPlanilha onClick={planilha} />
      </div>
      <div className="mt-3">
        <BarraFiltros opcoes={opcoes} filtros={filtros} busca="">
          <FiltroUrl nome="situacao" rotulo={FILTROS_REALIZADAS[0].rotulo} opcoes={FILTROS_REALIZADAS.slice(1).map((f) => ({ valor: f.id, rotulo: f.rotulo }))} valor={filtros.situacao} />
        </BarraFiltros>
      </div>
      <p className="mt-4 text-[13px] text-muted">
        {periodoPorExtenso(periodo)} · <span className="text-text">{linhas.length}</span> ação(ões) que foram a campo
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi rotulo="Ações" valor={inteiro(linhas.length)} detalhe={`${inteiro(total.horas)} h de equipe em campo`} />
        <Kpi rotulo="Pontualidade" valor={pct(total.comHora ? (total.pontuais / total.comHora) * 100 : null, 0)} detalhe="ações com toda a equipe no horário" />
        <Kpi rotulo="Pessoas abordadas" valor={inteiro(total.abordagens)} detalhe={`${inteiro(total.amostras)} amostras`} />
        <Kpi rotulo="Vendas" valor={`${inteiro(total.vendas)} un.`} detalhe={`conversão ${pct(total.abordagens ? (total.vendas / total.abordagens) * 100 : null)}`} />
        <Kpi rotulo="Com as 3 fotos" valor={pct(linhas.length ? (total.completas / linhas.length) * 100 : null, 0)} detalhe={`${total.completas} de ${linhas.length}`} />
        <Kpi rotulo="Ocorrências em aberto" valor={inteiro(total.abertas)} cor={total.abertas ? "#F2856B" : undefined} detalhe="trate em Central de pendências" />
      </div>

      {linhas.length ? (
        <div className="mt-4 overflow-x-auto rounded-[10px] border border-line">
          <table className="w-full min-w-[1080px] text-[12.5px]">
            <thead className="bg-surface text-left text-[11.5px] text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Data</th>
                <th className="px-3 py-2 font-medium">Ação</th>
                <th className="px-3 py-2 font-medium">Equipe</th>
                <th className="px-3 py-2 font-medium">Horário real</th>
                <th className="px-3 py-2 font-medium">Situação</th>
                <th className="px-3 py-2 text-right font-medium">Abordagens</th>
                <th className="px-3 py-2 text-right font-medium">Vendas</th>
                <th className="px-3 py-2 text-right font-medium">Conversão</th>
                <th className="px-3 py-2 text-right font-medium">Aceitação</th>
                <th className="px-3 py-2 font-medium">Fotos</th>
                <th className="px-3 py-2 text-right font-medium">Ocorrências</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {linhas.map((l) => {
                const at = atraso(l.atrasoMin);
                return (
                  <tr key={l.id} className="align-top transition hover:bg-surface/60">
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <div className="font-medium">{mostrarDia(l.dia, true)}</div>
                      <div className="text-[11.5px] text-muted">
                        {nomeDiaDaSemana(l.dia).slice(0, 3)}
                        {l.inicio ? ` · ${l.inicio}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`/ativacao/acoes/${l.id}`} className="font-medium hover:text-accent">
                        {l.titulo}
                      </Link>
                      <div className="text-[11.5px] text-muted">{[l.marca, l.evento, l.cidade].filter(Boolean).join(" · ")}</div>
                      {l.projeto && <div className="text-[11.5px] text-faint">Projeto {l.projeto}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="tabular-nums">
                        {l.presentes}/{l.equipe.length} presente(s)
                      </div>
                      <div className="max-w-[14rem] text-[11.5px] text-muted">
                        {l.equipe.map((e, i) => (
                          <span key={i} className={e.presente ? "" : "line-through opacity-70"} title={e.presente ? "Fez check-in" : "Sem check-in"}>
                            {e.nome.split(" ")[0]}
                            {i < l.equipe.length - 1 ? ", " : ""}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {l.primeiroCheckin ? (
                        <>
                          <div className="tabular-nums">
                            {horaDe(l.primeiroCheckin)} – {l.ultimoCheckout ? horaDe(l.ultimoCheckout) : "em campo"}
                          </div>
                          {at && (
                            <div className="text-[11.5px]" style={{ color: at.cor }}>
                              chegada {at.texto}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-muted">sem check-in</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-[2px] text-[11px] font-semibold" style={{ color: l.situacao.cor, background: `${l.situacao.cor}1f` }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: l.situacao.cor }} />
                        {l.situacao.nome}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{inteiro(l.resultado.abordagens)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{inteiro(l.resultado.vendas)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(l.resultado.conversao)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{l.resultado.aceitacao !== null ? decimal(l.resultado.aceitacao) : "—"}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        {ETAPAS_FOTO.map((x) => {
                          const tem = l.etapas.includes(x);
                          return (
                            <span
                              key={x}
                              title={`${NOME_ETAPA[x]}: ${tem ? "com foto" : "sem foto"}`}
                              className={`rounded px-1 py-px text-[10.5px] ${tem ? "bg-[#163a2c] text-[#6FDCA5]" : "bg-surface2 text-faint"}`}
                            >
                              {NOME_ETAPA[x].slice(0, 3)}
                            </span>
                          );
                        })}
                        {l.fotos > 0 && (
                          <Link href={`/ativacao/fotos?de=${l.dia}&ate=${l.dia}&busca=${encodeURIComponent(l.titulo)}`} className="ml-1 text-muted hover:text-accent" title="Ver as fotos">
                            <Camera className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {l.ocorrencias ? (
                        <span className={l.abertas ? "inline-flex items-center gap-1 text-[#F2856B]" : ""}>
                          {l.abertas > 0 && <AlertTriangle className="h-3.5 w-3.5" />}
                          {l.ocorrencias}
                          {l.abertas > 0 && <span className="text-[11px]"> ({l.abertas} aberta{l.abertas > 1 ? "s" : ""})</span>}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4">
          <Vazio>Nenhuma ação foi a campo neste período com esses filtros.</Vazio>
        </div>
      )}
    </div>
  );
}
