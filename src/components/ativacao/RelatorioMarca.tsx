"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FileDown, Loader2 } from "lucide-react";
import { Symbol } from "@/components/brand/Logo";
import {
  ETAPAS_FOTO,
  NOME_ETAPA,
  NOME_SITUACAO,
  PRESETS_ATIV,
  decimal,
  hojeBR,
  inteiro,
  mostrarDia,
  nomeAceitacao,
  pct,
  periodoDoPreset,
  periodoPorExtenso,
  resultadoDe,
  type AcaoTela,
  type DadosPainelAtiv,
  type Periodo,
  type Ref,
} from "@/lib/ativacao/regras";
import { Campo, Vazio } from "./pecas";

/* Relatório para a marca: monta, mostra a prévia (a própria folha) e imprime em PDF. */

const SECOES = [
  { id: "resumo", rotulo: "Resumo com os indicadores" },
  { id: "acoes", rotulo: "Resultado por ação" },
  { id: "fotos", rotulo: "Galeria de fotos" },
  { id: "ocorrencias", rotulo: "Ocorrências" },
  { id: "observacoes", rotulo: "Observações da equipe" },
  { id: "agenda", rotulo: "Agenda executada (todas as ações e a situação)" },
] as const;
type IdSecao = (typeof SECOES)[number]["id"];

const TINTA = "#1d1424";
const SUAVE = "#6b5f75";
const LINHA = "#e6dfeb";
const ROXO = "#8013a8";

export function RelatorioMarca({
  periodo,
  marca,
  evento,
  marcas,
  eventos,
  acoes,
  dados,
  geradoEm,
}: {
  periodo: Periodo;
  marca: Ref | null;
  evento: Ref | null;
  marcas: Ref[];
  eventos: Ref[];
  acoes: AcaoTela[];
  dados: DadosPainelAtiv | null;
  geradoEm: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pendente, iniciar] = useTransition();
  const [f, setF] = useState({ marca: marca?.id ?? "", evento: evento?.id ?? "", de: periodo.de, ate: periodo.ate });
  const [secoes, setSecoes] = useState<Set<IdSecao>>(new Set(["resumo", "acoes", "fotos", "observacoes"]));
  const [mensagem, setMensagem] = useState("");

  function montar(p: Partial<typeof f> = {}) {
    const n = { ...f, ...p };
    setF(n);
    if (!n.marca) return;
    const q = new URLSearchParams({ marca: n.marca, de: n.de, ate: n.ate, ...(n.evento ? { evento: n.evento } : {}) });
    iniciar(() => router.push(`${pathname}?${q.toString()}`));
  }

  const tem = (s: IdSecao) => secoes.has(s);
  const realizadas = acoes.filter((a) => a.situacao === "realizada");
  const r = dados?.resultado;

  return (
    <div className="mx-auto grid grid-cols-1 max-w-7xl gap-5 lg:grid-cols-[19rem_1fr] print:block">
      {/* Montagem */}
      <aside className="card h-fit space-y-3.5 p-4 print:hidden lg:sticky lg:top-4">
        <h2 className="text-[14px] font-semibold">Montar relatório</h2>
        <Campo rotulo="Marca *">
          <select className="field" value={f.marca} onChange={(e) => montar({ marca: e.target.value })}>
            <option value="">Escolha a marca…</option>
            {marcas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Evento (opcional)">
          <select className="field" value={f.evento} onChange={(e) => montar({ evento: e.target.value })}>
            <option value="">Todos os eventos</option>
            {eventos.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </Campo>
        <div>
          <span className="mb-1 block text-[12px] font-medium text-dim">Período</span>
          <div className="mb-2 flex flex-wrap gap-1">
            {PRESETS_ATIV.filter((p) => p.id !== "prox30").map((p) => (
              <button key={p.id} type="button" onClick={() => montar(periodoDoPreset(p.id, hojeBR()))} className="rounded-md px-2 py-1 text-[11.5px] text-dim hover:bg-surface hover:text-text">
                {p.rotulo}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <input type="date" aria-label="De" className="field w-full min-w-0 px-2 py-1.5 text-[12.5px]" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} onBlur={() => montar()} />
            <input type="date" aria-label="Até" className="field w-full min-w-0 px-2 py-1.5 text-[12.5px]" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} onBlur={() => montar()} />
          </div>
        </div>
        <fieldset>
          <legend className="mb-1 text-[12px] font-medium text-dim">O que entra</legend>
          {SECOES.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-2 py-1 text-[12.5px]">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#8013a8]"
                checked={secoes.has(s.id)}
                onChange={(e) => {
                  const n = new Set(secoes);
                  if (e.target.checked) n.add(s.id);
                  else n.delete(s.id);
                  setSecoes(n);
                }}
              />
              {s.rotulo}
            </label>
          ))}
        </fieldset>
        <Campo rotulo="Mensagem de abertura (opcional)">
          <textarea className="field min-h-[80px] text-[12.5px]" value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={1200} placeholder="Ex.: Obrigado pela parceria! Abaixo, o resultado das ações…" />
        </Campo>
        <button type="button" className="btn-primary w-full" disabled={!dados || pendente} onClick={() => window.print()}>
          {pendente ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Gerar PDF
        </button>
        <p className="text-[11px] leading-snug text-faint">
          O PDF sai pela impressão do navegador: escolha “Salvar como PDF”. O relatório para a marca não mostra custos, cachês nem margem.
        </p>
      </aside>

      {/* Folha */}
      <div className={pendente ? "opacity-60 transition" : "transition"}>
        {!dados || !marca ? (
          <Vazio>Escolha a marca para ver a prévia do relatório.</Vazio>
        ) : (
          <article className="folha-marca rounded-[10px] bg-white p-6 shadow-xl sm:p-9" style={{ color: TINTA }}>
            {/* Capa */}
            <header className="flex items-start justify-between gap-4 border-b pb-5" style={{ borderColor: LINHA }}>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: ROXO }}>
                  Relatório de ativação
                </div>
                <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight">{marca.nome}</h1>
                <p className="mt-1 text-[13px]" style={{ color: SUAVE }}>
                  {periodoPorExtenso(periodo)}
                  {evento && ` · ${evento.nome}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Symbol className="h-9 w-9" />
                <div className="leading-none">
                  <div className="text-[15px] font-semibold">Agência NIX</div>
                  <div className="mt-1 text-[9px] uppercase tracking-[0.18em]" style={{ color: SUAVE }}>
                    Foco · Energia · Precisão
                  </div>
                </div>
              </div>
            </header>
            {mensagem && <p className="mt-5 whitespace-pre-line text-[13.5px] leading-relaxed">{mensagem}</p>}

            {acoes.length === 0 && <p className="mt-6 text-[13px]" style={{ color: SUAVE }}>Nenhuma ação aprovada desta marca no período.</p>}

            {tem("resumo") && r && acoes.length > 0 && (
              <section className="mt-6">
                <Titulo>Resumo</Titulo>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Numero rotulo="Ações realizadas" valor={inteiro(dados.realizadas)} detalhe={`de ${dados.programadas} programada(s)`} />
                  <Numero rotulo="Público nas ações" valor={inteiro(dados.publicoReal)} />
                  <Numero rotulo="Pessoas abordadas" valor={inteiro(r.abordagens)} />
                  <Numero rotulo="Amostras / brindes" valor={inteiro(r.amostras)} />
                  <Numero rotulo="Vendas na ação" valor={`${inteiro(r.vendas)} un.`} />
                  <Numero rotulo="Conversão" valor={pct(r.conversao)} detalhe="vendas ÷ abordagens" />
                  <Numero rotulo="Leads / cadastros" valor={inteiro(r.leads)} />
                  <Numero rotulo="Aceitação do público" valor={r.aceitacao !== null ? decimal(r.aceitacao) : "—"} detalhe={r.aceitacao !== null ? `${nomeAceitacao(r.aceitacao)} · escala 1 a 5` : undefined} />
                </div>
                <p className="mt-3 text-[12px]" style={{ color: SUAVE }}>
                  {new Set(realizadas.map((a) => `${a.local}|${a.cidade}`)).size} local(is), {dados.equipe} pessoa(s) na equipe de campo, {inteiro(dados.horas)} h de ação
                  {dados.fotosCompletas !== null && ` · ${pct(dados.fotosCompletas, 0)} das ações com as 3 fotos`}.
                </p>
              </section>
            )}

            {tem("acoes") && realizadas.length > 0 && (
              <section className="mt-7">
                <Titulo>Resultado por ação</Titulo>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-[12px]">
                    <thead>
                      <tr className="text-left" style={{ color: SUAVE }}>
                        <th className="py-1.5 pr-2 font-medium">Data</th>
                        <th className="py-1.5 pr-2 font-medium">Ação</th>
                        <th className="py-1.5 pr-2 text-right font-medium">Público</th>
                        <th className="py-1.5 pr-2 text-right font-medium">Abordagens</th>
                        <th className="py-1.5 pr-2 text-right font-medium">Amostras</th>
                        <th className="py-1.5 pr-2 text-right font-medium">Vendas</th>
                        <th className="py-1.5 text-right font-medium">Conversão</th>
                      </tr>
                    </thead>
                    <tbody>
                      {realizadas.map((a) => {
                        const x = resultadoDe(a.escalas.filter((e) => e.checkin));
                        return (
                          <tr key={a.id} className="border-t" style={{ borderColor: LINHA }}>
                            <td className="py-1.5 pr-2 tabular-nums">{mostrarDia(a.dia, true)}</td>
                            <td className="py-1.5 pr-2">
                              {a.titulo}
                              <span style={{ color: SUAVE }}>{a.cidade ? ` · ${a.cidade}` : ""}</span>
                            </td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{a.publicoReal !== null ? inteiro(a.publicoReal) : "—"}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{inteiro(x.abordagens)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{inteiro(x.amostras)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{inteiro(x.vendas)}</td>
                            <td className="py-1.5 text-right tabular-nums">{pct(x.conversao)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {tem("fotos") && realizadas.some((a) => a.escalas.some((e) => e.fotos.length)) && (
              <section className="quebra-antes mt-7">
                <Titulo>Fotos das ações</Titulo>
                <div className="space-y-5">
                  {realizadas
                    .filter((a) => a.escalas.some((e) => e.fotos.length))
                    .map((a) => {
                      const fotos = a.escalas.flatMap((e) => e.fotos);
                      return (
                        <div key={a.id} className="evitar-quebra">
                          <div className="mb-1.5 text-[12.5px] font-semibold">
                            {a.titulo} <span className="font-normal" style={{ color: SUAVE }}>· {mostrarDia(a.dia)}{a.cidade ? ` · ${a.cidade}` : ""}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {ETAPAS_FOTO.map((etapa) => {
                              const foto = fotos.find((x) => x.etapa === etapa);
                              return (
                                <figure key={etapa}>
                                  {foto ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={foto.url} alt={`${NOME_ETAPA[etapa]} · ${a.titulo}`} className="aspect-[4/3] w-full rounded object-cover" />
                                  ) : (
                                    <div className="flex aspect-[4/3] w-full items-center justify-center rounded text-[11px]" style={{ background: "#f4f0f6", color: SUAVE }}>
                                      sem foto
                                    </div>
                                  )}
                                  <figcaption className="mt-0.5 text-[10.5px]" style={{ color: SUAVE }}>
                                    {NOME_ETAPA[etapa]}
                                  </figcaption>
                                </figure>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </section>
            )}

            {tem("ocorrencias") && realizadas.some((a) => a.escalas.some((e) => e.ocorrencias.length)) && (
              <section className="mt-7">
                <Titulo>Ocorrências</Titulo>
                <ul className="space-y-1.5 text-[12.5px]">
                  {realizadas.flatMap((a) =>
                    a.escalas.flatMap((e) =>
                      e.ocorrencias.map((o) => (
                        <li key={o.id} className="evitar-quebra">
                          <span className="font-medium">{o.tipo}</span>
                          <span style={{ color: SUAVE }}> · {a.titulo}, {mostrarDia(a.dia, true)}</span>
                          {o.texto && <span> — {o.texto}</span>}
                          {o.tratada && o.resposta && <span style={{ color: SUAVE }}> (tratado: {o.resposta})</span>}
                        </li>
                      )),
                    ),
                  )}
                </ul>
              </section>
            )}

            {tem("observacoes") && realizadas.some((a) => a.escalas.some((e) => e.observacao)) && (
              <section className="mt-7">
                <Titulo>Observações da equipe</Titulo>
                <ul className="space-y-1.5 text-[12.5px]">
                  {realizadas.flatMap((a) =>
                    a.escalas
                      .filter((e) => e.observacao)
                      .map((e) => (
                        <li key={e.id} className="evitar-quebra">
                          “{e.observacao}” <span style={{ color: SUAVE }}>· {a.titulo}, {mostrarDia(a.dia, true)}</span>
                        </li>
                      )),
                  )}
                </ul>
              </section>
            )}

            {tem("agenda") && acoes.length > 0 && (
              <section className="mt-7">
                <Titulo>Agenda executada</Titulo>
                <table className="w-full text-[12px]">
                  <tbody>
                    {acoes.map((a) => (
                      <tr key={a.id} className="border-t" style={{ borderColor: LINHA }}>
                        <td className="w-16 py-1.5 tabular-nums">{mostrarDia(a.dia, true)}</td>
                        <td className="py-1.5">
                          {a.titulo}
                          <span style={{ color: SUAVE }}>{a.cidade ? ` · ${a.cidade}` : ""}</span>
                        </td>
                        <td className="py-1.5 text-right">{NOME_SITUACAO[a.situacao]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <footer className="mt-8 border-t pt-3 text-[10.5px]" style={{ borderColor: LINHA, color: SUAVE }}>
              Relatório gerado pela Agência NIX em {mostrarDia(geradoEm)}. Números registrados pela equipe de campo no app, no momento da ação.
            </footer>
          </article>
        )}
      </div>
    </div>
  );
}

function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: ROXO }}>
      {children}
    </h2>
  );
}

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="evitar-quebra rounded-lg border px-3 py-2.5" style={{ borderColor: LINHA }}>
      <div className="text-[11px]" style={{ color: SUAVE }}>
        {rotulo}
      </div>
      <div className="mt-0.5 text-[19px] font-semibold tabular-nums">{valor}</div>
      {detalhe && (
        <div className="text-[10.5px]" style={{ color: SUAVE }}>
          {detalhe}
        </div>
      )}
    </div>
  );
}
