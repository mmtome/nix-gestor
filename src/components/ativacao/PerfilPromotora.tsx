"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, MessageCircle, Wifi } from "lucide-react";
import {
  ETAPAS_FOTO,
  NOME_ETAPA,
  decimal,
  etapasComFoto,
  horaDe,
  horario,
  horasEmAcao,
  inteiro,
  mostrarDia,
  nomeDiaDaSemana,
  pct,
  pontual,
  reais,
  situacaoExibida,
  type AcaoTela,
  type Pagamento,
  type Periodo,
} from "@/lib/ativacao/regras";
import { type LinhaMonitor } from "@/lib/ativacao/visoes";
import { BarraPeriodo, Cartao, DadosPagamento, Kpi, Secao, Vazio } from "./pecas";
import { SeloHoje, linkWhatsapp, quando } from "./Promotoras";

type Pessoa = { id: string; nome: string; cidade: string; whatsapp: string; cache: number | null; ativa: boolean; exemplo: boolean; observacao: string };

function CopiarLink({ token }: { token: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost px-2 py-1 text-[11.5px]"
      onClick={async () => {
        await navigator.clipboard.writeText(`${window.location.origin}/campo/${token}`);
        setOk(true);
        setTimeout(() => setOk(false), 1800);
      }}
      title="Copiar o link do app desta ação"
    >
      {ok ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />} {ok ? "Copiado" : "Link do app"}
    </button>
  );
}

export function PerfilPromotora({
  pessoa,
  linha,
  acoes,
  proximas,
  periodo,
  pagamento,
}: {
  pessoa: Pessoa;
  linha: LinhaMonitor;
  acoes: AcaoTela[];
  proximas: AcaoTela[];
  periodo: Periodo;
  /** Só vem para administrador (undefined = não mostra). */
  pagamento?: Pagamento | null;
}) {
  const zap = linkWhatsapp(pessoa.whatsapp);
  const minha = (a: AcaoTela) => a.escalas.find((e) => e.promotora.id === pessoa.id)!;
  const historico = [...acoes].sort((x, y) => y.dia.localeCompare(x.dia) || (y.inicio ?? "").localeCompare(x.inicio ?? ""));
  const fotos = historico.flatMap((a) => minha(a).fotos.map((f) => ({ ...f, acao: a })));
  const ocorrencias = historico.flatMap((a) => minha(a).ocorrencias.map((o) => ({ ...o, acao: a })));

  return (
    <div className="mx-auto max-w-7xl">
      <Link href="/ativacao/promotoras" className="inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" /> Promotoras
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight">{pessoa.nome}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            {pessoa.cidade || "Sem cidade"}
            {pessoa.cache !== null && <> · cachê habitual {reais(pessoa.cache)}</>}
            {!pessoa.ativa && <> · inativa</>}
            {zap && (
              <a href={zap} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ok hover:underline">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            )}
          </p>
          {pessoa.observacao && <p className="mt-1 max-w-2xl text-[12.5px] text-dim">{pessoa.observacao}</p>}
          <div className="mt-2 flex items-center gap-2">
            <SeloHoje estado={linha.hoje.estado} />
            {linha.hoje.acaoId && (
              <Link href={`/ativacao/acoes/${linha.hoje.acaoId}`} className="text-[12px] text-muted hover:text-accent">
                {linha.hoje.texto}
              </Link>
            )}
            {linha.hoje.online && (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-ok">
                <Wifi className="h-3 w-3" /> app aberto
              </span>
            )}
          </div>
        </div>
        <Link href="/ativacao/cadastros" className="btn-ghost">
          Editar cadastro
        </Link>
      </div>

      {pagamento !== undefined && (
        <Cartao titulo="Dados de pagamento" className="mt-4">
          <DadosPagamento p={pagamento} nome={pessoa.nome} />
        </Cartao>
      )}

      <div className="mt-4">
        <BarraPeriodo periodo={periodo} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi rotulo="Nota no período" valor={linha.presentes ? String(linha.nota) : "—"} detalhe="presença 40 · pontualidade 30 · fotos 30" />
        <Kpi rotulo="Presença" valor={`${linha.presentes}/${linha.escaladas}`} detalhe={`${decimal(linha.horas, 0)} h em campo`} />
        <Kpi rotulo="Pontualidade" valor={pct(linha.pontualidade, 0)} detalhe="check-in até 10 min do início" />
        <Kpi rotulo="Pessoas abordadas" valor={inteiro(linha.abordagens)} detalhe={`${inteiro(linha.vendas)} vendas · ${pct(linha.conversao)}`} />
        <Kpi rotulo="Fotos completas" valor={pct(linha.fotos, 0)} detalhe={`${inteiro(fotos.length)} foto(s) no período`} />
        <Kpi rotulo="Cachês" valor={reais(linha.caches, true)} detalhe={linha.cachesAPagar ? `${reais(linha.cachesAPagar)} a pagar` : linha.caches ? "tudo pago" : "nenhum no período"} />
      </div>

      <Secao titulo="Próximas ações" subtitulo="Os próximos 45 dias. Mande o link do app para ela fazer o check-in no dia.">
        {proximas.length ? (
          <ul className="divide-y divide-line rounded-[10px] border border-line">
            {proximas.map((a) => {
              const e = minha(a);
              const s = situacaoExibida(a);
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-[12.5px]">
                  <div className="w-24 shrink-0">
                    <div className="font-medium">{mostrarDia(a.dia, true)}</div>
                    <div className="text-[11.5px] text-muted">{nomeDiaDaSemana(a.dia)}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/ativacao/acoes/${a.id}`} className="font-medium hover:text-accent">
                      {a.titulo}
                    </Link>
                    <div className="text-[11.5px] text-muted">{[horario(a.inicio, a.fim), a.marca?.nome, a.cidade].filter(Boolean).join(" · ")}</div>
                  </div>
                  <span className="rounded-full px-2 py-[2px] text-[11px] font-semibold" style={{ color: s.cor, background: `${s.cor}1f` }}>
                    {s.nome}
                  </span>
                  <CopiarLink token={e.token} />
                </li>
              );
            })}
          </ul>
        ) : (
          <Vazio>Nenhuma ação marcada para ela nos próximos 45 dias.</Vazio>
        )}
      </Secao>

      <Secao titulo="Histórico no período">
        {historico.length ? (
          <div className="overflow-x-auto rounded-[10px] border border-line">
            <table className="w-full min-w-[960px] text-[12.5px]">
              <thead className="bg-surface text-left text-[11.5px] text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Data</th>
                  <th className="px-3 py-2 font-medium">Ação</th>
                  <th className="px-3 py-2 font-medium">Turno</th>
                  <th className="px-3 py-2 text-right font-medium">Abordagens</th>
                  <th className="px-3 py-2 text-right font-medium">Vendas</th>
                  <th className="px-3 py-2 text-right font-medium">Aceitação</th>
                  <th className="px-3 py-2 font-medium">Fotos</th>
                  <th className="px-3 py-2 text-right font-medium">Cachê</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {historico.map((a) => {
                  const e = minha(a);
                  const p = pontual(a, e);
                  const h = horasEmAcao(e);
                  const etapas = etapasComFoto(e.fotos);
                  return (
                    <tr key={a.id} className="align-top">
                      <td className="whitespace-nowrap px-3 py-2.5">{mostrarDia(a.dia, true)}</td>
                      <td className="px-3 py-2.5">
                        <Link href={`/ativacao/acoes/${a.id}`} className="font-medium hover:text-accent">
                          {a.titulo}
                        </Link>
                        <div className="text-[11.5px] text-muted">{[a.marca?.nome, a.evento?.nome].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {e.checkin ? (
                          <>
                            <span className="tabular-nums">
                              {horaDe(e.checkin)} – {e.checkout ? horaDe(e.checkout) : "aberto"}
                            </span>
                            <div className="text-[11.5px]" style={{ color: p === false ? "#E8B04A" : "#6FDCA5" }}>
                              {p === null ? "" : p ? "no horário" : "chegou atrasada"}
                              {h ? ` · ${decimal(h)} h` : ""}
                            </div>
                          </>
                        ) : (
                          <span className="text-muted">{a.situacao === "aprovada" && a.dia >= periodo.ate ? "ainda não" : "sem check-in"}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{inteiro(e.abordagens)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{inteiro(e.vendas)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{e.aceitacao ?? "—"}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1">
                          {ETAPAS_FOTO.map((x) => (
                            <span key={x} className={`rounded px-1 py-px text-[10.5px] ${etapas.has(x) ? "bg-[#163a2c] text-[#6FDCA5]" : "bg-surface2 text-faint"}`} title={NOME_ETAPA[x]}>
                              {NOME_ETAPA[x].slice(0, 3)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                        {e.checkin && e.cache ? (
                          <>
                            {reais(e.cache)}
                            <div className={`text-[11px] ${e.cachePago ? "text-ok" : "text-[#E8B04A]"}`}>{e.cachePago ? "pago" : "a pagar"}</div>
                          </>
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
          <Vazio>Nenhuma ação dela no período.</Vazio>
        )}
      </Secao>

      <div className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Cartao titulo="Fotos recentes" nota={fotos.length ? `${fotos.length} no período` : undefined}>
          {fotos.length ? (
            <>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {fotos.slice(0, 12).map((f) => (
                  <li key={f.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`${f.url}?mini=1`} alt={`${NOME_ETAPA[f.etapa]} · ${f.acao.titulo}`} loading="lazy" className="aspect-[4/3] w-full rounded-md bg-surface2 object-cover" />
                    <p className="mt-0.5 truncate text-[10.5px] text-muted">
                      {NOME_ETAPA[f.etapa]} · {mostrarDia(f.acao.dia, true)}
                    </p>
                  </li>
                ))}
              </ul>
              <Link href={`/ativacao/fotos?pessoa=${pessoa.id}&de=${periodo.de}&ate=${periodo.ate}`} className="mt-3 inline-block text-[12.5px] text-accent hover:underline">
                Ver todas as fotos dela →
              </Link>
            </>
          ) : (
            <Vazio>Sem fotos no período.</Vazio>
          )}
        </Cartao>
        <Cartao titulo="Ocorrências registradas">
          {ocorrencias.length ? (
            <ul className="space-y-2.5">
              {ocorrencias.map((o) => (
                <li key={o.id} className="text-[12.5px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{o.tipo}</span>
                    <span className="text-[11.5px] text-muted">
                      {mostrarDia(o.acao.dia, true)} · {o.acao.titulo}
                    </span>
                    <span className={`text-[11px] ${o.tratada ? "text-ok" : "text-[#F2856B]"}`}>{o.tratada ? "tratada" : "em aberto"}</span>
                  </div>
                  {o.texto && <p className="text-dim">“{o.texto}”</p>}
                </li>
              ))}
            </ul>
          ) : (
            <Vazio>Nenhuma ocorrência no período.</Vazio>
          )}
        </Cartao>
      </div>
      <p className="mt-4 text-[11.5px] text-faint">Último registro: {quando(linha.ultimoRegistro)}.</p>
    </div>
  );
}
