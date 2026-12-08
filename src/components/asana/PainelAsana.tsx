"use client";

/**
 * Aba Asana — a folha de produção, igual na tela e no PDF.
 *
 * Seções: visão geral (peças), quem fez o quê (ranking por pessoa, artes,
 * vídeos), prazos e atrasos, ritmo (semanas e horários), fluxo e refação,
 * tipos e pedidos. Peças comparam com o período anterior do mesmo tamanho;
 * etapas não (as etapas do período anterior não são lidas, para poupar a API).
 */

import { ArrowDown, ArrowUp, ExternalLink, Info, Minus, TriangleAlert } from "lucide-react";
import { Symbol } from "@/components/brand/Logo";
import { decimal, numero, porcento } from "@/lib/relatorio";
import { DIAS_CURTOS } from "@/lib/direct";
import { dataCurta, periodoPorExtenso, variacao } from "@/lib/painel";
import { FAIXAS_DE_ATRASO, horasPorExtenso, type DadosAsana, type Etapa, type LinhaPessoa, type LinhaProdutor, type Par } from "@/lib/asana/metricas";
import { BarrasH, Colunas, MapaDeCalor, SERIE, Segmentada } from "@/components/painel/graficosPainel";

/* ---------------------------------------------------------------- blocos */

const BOM = "#6FDCA5";
const RUIM = "#F2856B";

type Tipo = "n" | "pct";

function Delta({ par, tipo, bomSe = "sobe" }: { par: Par; tipo: Tipo; bomSe?: "sobe" | "desce" }) {
  const emPontos = tipo === "pct";
  const x = emPontos
    ? par.atual !== null && par.anterior !== null
      ? par.atual - par.anterior
      : null
    : variacao(par);
  if (x === null) return <span className="text-faint">sem comparação</span>;
  const estavel = emPontos ? Math.abs(x) < 0.5 : Math.abs(x) < 0.5;
  const subiu = x > 0;
  const bom = bomSe === "sobe" ? subiu : !subiu;
  const cor = estavel ? "#A093AB" : bom ? BOM : RUIM;
  const Icone = estavel ? Minus : subiu ? ArrowUp : ArrowDown;
  const texto = estavel
    ? "estável"
    : emPontos
      ? `${subiu ? "+" : "−"}${decimal(Math.abs(x), 1)} p.p.`
      : `${subiu ? "+" : "−"}${decimal(Math.abs(x), 1)}%`;
  return (
    <span className="inline-flex items-center gap-0.5 font-semibold tabular-nums" style={{ color: cor }}>
      <Icone className="h-3.5 w-3.5" strokeWidth={2.5} />
      {texto}
    </span>
  );
}

function Secao({ numero: n, titulo, subtitulo, children }: { numero: string; titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <section className="mt-10 print:mt-7">
      <header className="painel-titulo mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 border-b border-line pb-2.5">
        <div className="flex items-baseline gap-3">
          <span className="text-[12px] font-semibold tabular-nums text-accent">{n}</span>
          <h2 className="text-[18px] font-semibold tracking-tight">{titulo}</h2>
        </div>
        {subtitulo && <p className="text-[12px] text-muted">{subtitulo}</p>}
      </header>
      {children}
    </section>
  );
}

function Cartao({ titulo, nota, children, className = "" }: { titulo?: string; nota?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={`card evitar-quebra p-5 ${className}`}>
      {(titulo || nota) && (
        <div className="mb-4">
          {titulo && <h3 className="text-[13.5px] font-semibold text-text">{titulo}</h3>}
          {nota && <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{nota}</p>}
        </div>
      )}
      {children}
    </div>
  );
}

function Kpi({ rotulo, par, tipo = "n", bomSe = "sobe", dica, detalhe }: { rotulo: string; par: Par; tipo?: Tipo; bomSe?: "sobe" | "desce"; dica?: string; detalhe?: React.ReactNode }) {
  const fmt = (v: number) => (tipo === "pct" ? porcento(v, 0) : numero(v));
  return (
    <div className="card evitar-quebra flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-medium text-muted">{rotulo}</span>
        {dica && (
          <span title={dica} className="text-faint print:hidden">
            <Info className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-2 text-[27px] font-semibold leading-none tracking-tight text-text">{par.atual === null ? "—" : fmt(par.atual)}</div>
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-2.5 text-[11.5px]">
        <Delta par={par} tipo={tipo} bomSe={bomSe} />
        {par.anterior !== null && <span className="text-faint">antes {fmt(par.anterior)}</span>}
      </div>
      {detalhe && <div className="mt-1 text-[11.5px] text-muted">{detalhe}</div>}
    </div>
  );
}

function Numero({ rotulo, valor, detalhe, dica }: { rotulo: string; valor: string; detalhe?: React.ReactNode; dica?: string }) {
  return (
    <div className="card evitar-quebra p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-medium text-muted">{rotulo}</span>
        {dica && (
          <span title={dica} className="text-faint print:hidden">
            <Info className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-2 text-[24px] font-semibold leading-none tracking-tight text-text">{valor}</div>
      {detalhe && <div className="mt-2 text-[11.5px] leading-relaxed text-muted">{detalhe}</div>}
    </div>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-[12.5px] text-muted">{children}</p>;
}

const pctOuTraco = (v: number | null) => (v === null ? "—" : porcento(v, 0));
const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/* ------------------------------------------------------------ ranking */

/** Colunas do ranking: as etapas que mais aparecem viram coluna; o resto vai em "Outras". */
const COLUNAS_RANKING: { etapa: Etapa; rotulo: string }[] = [
  { etapa: "Arte", rotulo: "Artes" },
  { etapa: "Alteração", rotulo: "Alterações" },
  { etapa: "Vídeo", rotulo: "Vídeos" },
  { etapa: "Texto", rotulo: "Textos" },
  { etapa: "Aprovação", rotulo: "Aprovações" },
  { etapa: "Publicação", rotulo: "Publicações" },
  { etapa: "Demanda", rotulo: "Demandas" },
];

function TabelaPessoas({ pessoas }: { pessoas: LinhaPessoa[] }) {
  const colunas = COLUNAS_RANKING.filter((c) => pessoas.some((p) => (p.porEtapa[c.etapa] ?? 0) > 0));
  const outras = (p: LinhaPessoa) => p.total - colunas.reduce((s, c) => s + (p.porEtapa[c.etapa] ?? 0), 0);
  const temOutras = pessoas.some((p) => outras(p) > 0);
  const th = "px-2.5 py-2 text-right font-medium";
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[760px] text-[12.5px]">
        <thead className="bg-surface text-[11.5px] text-muted">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Pessoa</th>
            <th className={th}>Etapas</th>
            {colunas.map((c) => (
              <th key={c.etapa} className={th}>
                {c.rotulo}
              </th>
            ))}
            {temOutras && <th className={th}>Outras</th>}
            <th className={th} title="Das etapas com prazo concluídas no período">
              No prazo
            </th>
            <th className={th} title="Mediana do atraso das que atrasaram (mais de 15 min)">
              Atraso típico
            </th>
            <th className={th} title="Etapas abertas com prazo vencido agora">
              Atrasadas agora
            </th>
            <th className={th} title="Etapas abertas com prazo nos próximos 7 dias">
              Próx. 7 dias
            </th>
          </tr>
        </thead>
        <tbody>
          {pessoas.map((p) => {
            const taxa = p.comPrazo ? (p.noPrazo / p.comPrazo) * 100 : null;
            return (
              <tr key={p.nome} className="border-t border-line">
                <td className="px-3 py-2">
                  <div className="font-medium text-text">{p.nome}</div>
                  {p.funcao && <div className="text-[11px] text-faint">mais faz: {p.funcao.toLowerCase()}</div>}
                </td>
                <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-text">{numero(p.total)}</td>
                {colunas.map((c) => (
                  <td key={c.etapa} className="px-2.5 py-2 text-right tabular-nums text-dim">
                    {p.porEtapa[c.etapa] ? numero(p.porEtapa[c.etapa]!) : <span className="text-faint">·</span>}
                  </td>
                ))}
                {temOutras && (
                  <td className="px-2.5 py-2 text-right tabular-nums text-dim">{outras(p) ? numero(outras(p)) : <span className="text-faint">·</span>}</td>
                )}
                <td className="px-2.5 py-2 text-right tabular-nums" style={{ color: taxa === null ? undefined : taxa >= 85 ? BOM : taxa < 70 ? RUIM : undefined }}>
                  {pctOuTraco(taxa)}
                </td>
                <td className="px-2.5 py-2 text-right tabular-nums text-dim">{p.atrasoMedioHoras === null ? "—" : horasPorExtenso(p.atrasoMedioHoras)}</td>
                <td className="px-2.5 py-2 text-right tabular-nums" style={{ color: p.atrasadasAgora ? RUIM : undefined }}>
                  {p.atrasadasAgora ? numero(p.atrasadasAgora) : <span className="text-faint">0</span>}
                </td>
                <td className="px-2.5 py-2 text-right tabular-nums text-dim">{p.proximos7 ? numero(p.proximos7) : <span className="text-faint">0</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Produtores({ linhas, cor, unidade }: { linhas: LinhaProdutor[]; cor: string; unidade: [string, string] }) {
  if (!linhas.length) return <Vazio>Nenhuma no período.</Vazio>;
  return (
    <BarrasH
      cor={cor}
      itens={linhas.slice(0, 12).map((l) => ({
        rotulo: l.nome,
        valor: l.feitas,
        texto: plural(l.feitas, unidade[0], unidade[1]),
        nota: l.alteracoes ? `+ ${plural(l.alteracoes, "alteração", "alterações")}` : undefined,
      }))}
    />
  );
}

/* ---------------------------------------------------------------- folha */

export function PainelAsana({ d, projeto }: { d: DadosAsana; projeto: string }) {
  const p = d.pecas;
  const local = new Date(new Date(d.geradoEm).getTime() - 3 * 3600_000).toISOString();
  const quando = `${dataCurta(local.slice(0, 10))} às ${local.slice(11, 16)}`;
  const titulo = (de: string, ate: string) => (de === ate ? dataCurta(de) : `${dataCurta(de)} a ${dataCurta(ate)}`);

  let n = 0;
  const proximo = () => String(++n).padStart(2, "0");

  // Segmentada tem 4 cores: do 4º tipo em diante vira "Outros", com os nomes.
  const tipos =
    p.porTipo.length <= SERIE.length
      ? p.porTipo
      : [
          ...p.porTipo.slice(0, SERIE.length - 1),
          {
            rotulo: `Outros (${p.porTipo.slice(SERIE.length - 1).map((t) => t.rotulo).join(", ")})`,
            valor: p.porTipo.slice(SERIE.length - 1).reduce((s, t) => s + t.valor, 0),
            noPrazoPct: null,
          },
        ];

  const taxaAlteracao = d.refacao.pecasComArte ? (d.refacao.pecasComAlteracao / d.refacao.pecasComArte) * 100 : null;
  const carga = d.pessoas.filter((x) => x.atrasadasAgora || x.proximos7).sort((a, b) => b.atrasadasAgora - a.atrasadasAgora || b.proximos7 - a.proximos7);
  const somaMapa = d.mapa.flat().reduce((s, x) => s + x, 0);

  return (
    <article className="folha-painel">
      {/* ------------------------------------------------------------ capa */}
      <header
        className="evitar-quebra relative overflow-hidden rounded-2xl border border-line px-5 py-6 sm:px-8 sm:py-7 print:px-8 print:py-7"
        style={{ background: "radial-gradient(130% 160% at 0% 0%, #5c1783 0%, #2a1235 42%, #1e1725 100%)" }}
      >
        <div className="pointer-events-none absolute -right-10 -top-16 opacity-[0.07]">
          <Symbol className="h-72 w-72" />
        </div>
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
              <Symbol className="h-4 w-4" /> Produção · Asana
            </div>
            <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-tight">{projeto}</h1>
            <div className="mt-1 text-[14px] text-dim">{d.projetos.join(" · ")}</div>
          </div>
          <div className="text-right">
            <div className="text-[19px] font-semibold first-letter:uppercase">{periodoPorExtenso(d.periodo)}</div>
            <div className="mt-0.5 text-[12.5px] text-dim">
              {d.dias} {d.dias === 1 ? "dia" : "dias"} · comparado com {titulo(d.anterior.de, d.anterior.ate)}
            </div>
            <div className="mt-1 text-[11.5px] text-muted">Dados da API do Asana · gerado em {quando}</div>
          </div>
        </div>
      </header>

      {d.avisos.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {d.avisos.map((a) => (
            <li key={a} className="flex items-start gap-2 rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-[12px] text-warn">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {a}
            </li>
          ))}
        </ul>
      )}

      {/* ---------------------------------------------------- visão geral */}
      <Secao numero={proximo()} titulo="Visão geral" subtitulo={`Peças comparadas com os ${d.dias} dias anteriores`}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4 print:grid-cols-4">
          <div
            className="card evitar-quebra relative flex flex-col overflow-hidden p-6 lg:col-span-2 lg:row-span-2 print:col-span-2 print:row-span-2"
            style={{ background: "linear-gradient(160deg, #2a1235 0%, #1e1725 70%)" }}
          >
            <span className="text-[12.5px] font-medium text-dim">Peças entregues</span>
            <div className="mt-3 text-[60px] font-semibold leading-none tracking-tight text-text">{numero(p.concluidas.atual ?? 0)}</div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
              <Delta par={p.concluidas} tipo="n" />
              {p.concluidas.anterior !== null && <span className="text-muted">antes {numero(p.concluidas.anterior)}</span>}
            </div>
            <p className="mt-2 text-[12px] text-muted">Tarefas do projeto concluídas no período (a peça é concluída quando é publicada).</p>
            <div className="mt-auto grid grid-cols-2 gap-4 border-t border-line pt-4 text-[12px]">
              <div>
                <div className="text-muted">Etapas concluídas</div>
                <div className="mt-1 text-[17px] font-semibold text-text">{numero(d.etapas.concluidas)}</div>
                <div className="text-faint">subtarefas: demanda, arte, legenda, aprovação…</div>
              </div>
              <div>
                <div className="text-muted">Tipo mais entregue</div>
                <div className="mt-1 text-[17px] font-semibold text-text">{p.porTipo[0]?.rotulo ?? "—"}</div>
                <div className="text-faint">{p.porTipo[0] ? plural(p.porTipo[0].valor, "peça", "peças") : "pela etiqueta da tarefa"}</div>
              </div>
            </div>
          </div>
          <Kpi
            rotulo="Peças no prazo"
            par={p.noPrazoPct}
            tipo="pct"
            dica="Peças concluídas até o prazo da tarefa: com a hora, quando tem (até 15 min depois ainda conta), e sem hora até o fim do dia."
            detalhe={`${plural(p.comPrazo - p.atrasadas, "peça", "peças")} de ${numero(p.comPrazo)} com prazo`}
          />
          <Numero
            rotulo="Atraso típico"
            valor={horasPorExtenso(p.atrasoMedioHoras)}
            dica="Mediana: metade das peças atrasadas passou menos que isso do prazo, metade mais."
            detalhe={p.atrasadas ? `nas ${plural(p.atrasadas, "peça que atrasou", "peças que atrasaram")}` : "nenhuma peça atrasou"}
          />
          <Numero
            rotulo="Do pedido à publicação"
            valor={horasPorExtenso(p.producaoMedianaHoras)}
            dica="Mediana: metade das peças levou menos que isso, metade mais."
            detalhe="mediana, da criação da tarefa até a conclusão"
          />
          <Numero
            rotulo="Pedidos em cima da hora"
            valor={p.comAntecedencia ? porcento((p.emCimaDaHora / p.comAntecedencia) * 100, 0) : "—"}
            dica="Peças criadas no Asana menos de 24 h antes do prazo."
            detalhe={`${plural(p.emCimaDaHora, "peça criada", "peças criadas")} a menos de 24 h do prazo · antecedência mediana ${horasPorExtenso(p.antecedenciaMedianaHoras)}`}
          />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-4 print:grid-cols-4">
          <Numero
            rotulo="Etapas no prazo"
            valor={pctOuTraco(d.etapas.noPrazoPct)}
            detalhe={`de ${plural(d.etapas.comPrazo, "etapa", "etapas")} com prazo`}
          />
          <Numero
            rotulo="Peças com alteração"
            valor={pctOuTraco(taxaAlteracao)}
            dica="Das peças com etapa de arte, quantas tiveram pelo menos uma subtarefa de alteração."
            detalhe={`${plural(d.refacao.alteracoes, "alteração", "alterações")} em ${plural(d.refacao.pecasComArte, "peça com arte", "peças com arte")}`}
          />
          <Numero
            rotulo="Atrasadas agora"
            valor={numero(p.abertasAtrasadas)}
            dica="Peças abertas com o prazo vencido nos últimos 30 dias."
            detalhe={
              p.esquecidas
                ? `+ ${plural(p.esquecidas, "peça aberta", "peças abertas")} com prazo vencido há mais de 30 dias (provavelmente esquecidas no Asana)`
                : "peças abertas com prazo vencido"
            }
          />
          <Numero
            rotulo="Prazo remarcado"
            valor={d.historico ? porcento((d.historico.comPrazoRemarcado / d.historico.pecas) * 100, 0) : "—"}
            dica="Peças do período cujo prazo foi mudado depois de marcado (o prazo marcado na criação não conta)."
            detalhe={d.historico ? `${plural(d.historico.comPrazoRemarcado, "peça", "peças")} · ${plural(d.historico.remarcacoes, "mudança", "mudanças")} de prazo` : "histórico não lido"}
          />
        </div>
      </Secao>

      {/* -------------------------------------------------- quem fez o quê */}
      <Secao numero={proximo()} titulo="Quem fez o quê" subtitulo="Etapas (subtarefas) concluídas no período, por responsável">
        {d.pessoas.length ? <TabelaPessoas pessoas={d.pessoas} /> : <Vazio>Nenhuma etapa concluída no período.</Vazio>}
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2">
          <Cartao titulo="Artes por pessoa" nota="Subtarefas de arte concluídas (ARTE, CAPA, THUMB…). As alterações aparecem à parte.">
            <Produtores linhas={d.artes} cor={SERIE[0]} unidade={["arte", "artes"]} />
          </Cartao>
          <Cartao titulo="Vídeos por pessoa" nota="Subtarefas de vídeo concluídas (REELS, EDIÇÃO, VÍDEO…), com as alterações à parte.">
            <Produtores linhas={d.videos} cor={SERIE[2]} unidade={["vídeo", "vídeos"]} />
          </Cartao>
        </div>
        {d.etapas.semResponsavel > 0 && (
          <p className="mt-2 text-[11.5px] text-muted">
            {plural(d.etapas.semResponsavel, "etapa concluída estava", "etapas concluídas estavam")} sem responsável no Asana (aparecem como “Sem responsável”).
          </p>
        )}
      </Secao>

      {/* ---------------------------------------------------- prazos */}
      <Secao numero={proximo()} titulo="Prazos e atrasos" subtitulo="Cada peça e cada etapa contra o próprio prazo">
        <Cartao
          titulo="Quanto atrasou"
          nota="Concluídas no período, pela diferença entre a conclusão e o prazo. Até 15 min depois da hora marcada conta como no prazo (é o tempo de postar e marcar a tarefa)."
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 print:grid-cols-2">
            {(
              [
                ["Peças", p.faixas, SERIE[0]],
                ["Etapas", d.etapas.faixas, SERIE[2]],
              ] as const
            ).map(([nome, faixas, cor]) => {
              const total = faixas.reduce((s, x) => s + x, 0);
              return (
                <div key={nome}>
                  <div className="mb-1 text-[12px] font-medium text-dim">
                    {nome} <span className="font-normal text-faint">· {numero(total)} com prazo</span>
                  </div>
                  {total ? (
                    <Colunas
                      nome={nome.toLowerCase()}
                      cor={cor}
                      W={520}
                      H={200}
                      itens={FAIXAS_DE_ATRASO.map((f, i) => ({
                        rotulo: f.rotulo,
                        titulo: f.rotulo,
                        valor: faixas[i],
                        extras: [{ nome: "do total", valor: porcento((faixas[i] / total) * 100, 0) }],
                      }))}
                    />
                  ) : (
                    <Vazio>Nada com prazo no período.</Vazio>
                  )}
                </div>
              );
            })}
          </div>
        </Cartao>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2">
          <Cartao titulo="No prazo por etapa" nota="Etapas concluídas no período até o prazo da subtarefa. Ao lado, o atraso típico (mediana) das que atrasaram.">
            {d.etapas.porEtapa.some((e) => e.noPrazoPct !== null) ? (
              <BarrasH
                cor={SERIE[0]}
                maximo={100}
                formatar={(v) => porcento(v, 0)}
                itens={d.etapas.porEtapa
                  .filter((e) => e.noPrazoPct !== null && e.n >= 3)
                  .sort((a, b) => b.n - a.n)
                  .map((e) => ({
                    rotulo: `${e.etapa} (${numero(e.n)})`,
                    valor: e.noPrazoPct!,
                    nota: e.atrasoMedioHoras !== null ? `atraso ${horasPorExtenso(e.atrasoMedioHoras)}` : undefined,
                  }))}
              />
            ) : (
              <Vazio>Sem etapas com prazo no período.</Vazio>
            )}
          </Cartao>
          <Cartao titulo="Carga agora" nota="Etapas abertas de peças ainda não publicadas: vencidas e com prazo nos próximos 7 dias.">
            {carga.length ? (
              <ul className="space-y-2 text-[12.5px]">
                {carga.slice(0, 12).map((x) => (
                  <li key={x.nome} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-dim">{x.nome}</span>
                    <span className="shrink-0 tabular-nums">
                      {x.atrasadasAgora > 0 && <span style={{ color: RUIM }}>{plural(x.atrasadasAgora, "atrasada", "atrasadas")}</span>}
                      {x.atrasadasAgora > 0 && x.proximos7 > 0 && <span className="text-faint"> · </span>}
                      {x.proximos7 > 0 && <span className="text-text">{plural(x.proximos7, "para os próximos 7 dias", "para os próximos 7 dias")}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Vazio>Ninguém com etapa vencida ou para os próximos 7 dias.</Vazio>
            )}
          </Cartao>
        </div>
        <Cartao
          className="mt-3"
          titulo="Atrasadas agora"
          nota="Etapas abertas com prazo vencido (até 30 dias), de peças ainda não publicadas. A lista é de agora, não do período."
        >
          {d.atrasadasAgora.length ? (
            <div className="max-h-[420px] overflow-auto rounded-md border border-line print:max-h-none">
              <table className="w-full text-[12px]">
                <thead className="sticky top-0 bg-surface text-left text-muted">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Responsável</th>
                    <th className="px-3 py-1.5 font-medium">Etapa</th>
                    <th className="px-3 py-1.5 font-medium">Peça</th>
                    <th className="px-3 py-1.5 text-right font-medium">Prazo</th>
                    <th className="px-3 py-1.5 text-right font-medium">Atraso</th>
                  </tr>
                </thead>
                <tbody>
                  {d.atrasadasAgora.slice(0, 60).map((a, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-3 py-1.5 text-text">{a.pessoa}</td>
                      <td className="px-3 py-1.5 text-dim">{a.etapa}</td>
                      <td className="px-3 py-1.5 text-dim">
                        {a.url ? (
                          <a href={a.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-text">
                            {a.peca} <ExternalLink className="h-3 w-3 shrink-0 text-faint print:hidden" />
                          </a>
                        ) : (
                          a.peca
                        )}
                        {d.projetos.length > 1 && <span className="ml-1.5 text-faint">· {a.projeto}</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-dim">{dataCurta(a.prazo)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums" style={{ color: RUIM }}>
                        {horasPorExtenso(a.horasDeAtraso)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Vazio>Nenhuma etapa atrasada agora.</Vazio>
          )}
          {d.atrasadasAgora.length > 60 && <p className="mt-2 text-[11.5px] text-muted">Mostrando as 60 mais atrasadas de {numero(d.atrasadasAgora.length)}.</p>}
        </Cartao>
      </Secao>

      {/* ------------------------------------------------------------ ritmo */}
      <Secao numero={proximo()} titulo="Ritmo" subtitulo={`Entregas ${d.granularidade === "semana" ? "por semana" : "por mês"} e horário em que as etapas são concluídas`}>
        <Cartao
          titulo={`Peças entregues ${d.granularidade === "semana" ? "por semana" : "por mês"}`}
          nota="Passe o mouse para ver artes, vídeos e alterações concluídas na mesma faixa."
        >
          {d.serie.some((s) => s.pecas) ? (
            <Colunas
              nome="peças"
              W={1000}
              H={240}
              itens={d.serie.map((s) => ({
                rotulo: s.rotulo,
                titulo: s.titulo,
                valor: s.pecas,
                extras: [
                  { nome: "artes", valor: numero(s.artes) },
                  { nome: "vídeos", valor: numero(s.videos) },
                  { nome: "alterações", valor: numero(s.alteracoes) },
                ],
              }))}
            />
          ) : (
            <Vazio>Nenhuma peça entregue no período.</Vazio>
          )}
        </Cartao>
        <Cartao className="mt-3" titulo="Quando as etapas são concluídas" nota={`${plural(somaMapa, "etapa", "etapas")} por dia da semana e hora (Brasília).`}>
          {somaMapa ? <MapaDeCalor mapa={d.mapa} dias={DIAS_CURTOS} unidade="etapas" /> : <Vazio>Nenhuma etapa concluída no período.</Vazio>}
        </Cartao>
      </Secao>

      {/* ---------------------------------------------------- fluxo e refação */}
      <Secao numero={proximo()} titulo="Fluxo e refação" subtitulo="Medianas das peças entregues no período">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
          {d.fluxo.map((f) => (
            <Numero key={f.nome} rotulo={f.nome} valor={horasPorExtenso(f.horas)} dica={f.dica} detalhe={`mediana de ${plural(f.n, "peça", "peças")}`} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2">
          <Cartao titulo="Peças com alteração, por tipo" nota="Das peças com etapa de arte, a parte que teve pelo menos uma alteração.">
            {d.refacao.porTipo.length ? (
              <BarrasH
                cor={SERIE[1]}
                maximo={100}
                formatar={(v) => porcento(v, 0)}
                itens={d.refacao.porTipo.slice(0, 8).map((t) => ({
                  rotulo: `${t.tipo} (${numero(t.pecas)})`,
                  valor: t.pecas ? (t.comAlteracao / t.pecas) * 100 : 0,
                  nota: `${numero(t.comAlteracao)} com alteração`,
                }))}
              />
            ) : (
              <Vazio>Nenhuma peça com arte no período.</Vazio>
            )}
          </Cartao>
          <Cartao titulo="Conversa nas peças" nota="Pelo histórico das tarefas das peças entregues no período.">
            {d.historico ? (
              <div className="grid grid-cols-2 gap-4 text-[12px]">
                <div>
                  <div className="text-muted">Comentários por peça</div>
                  <div className="mt-1 text-[20px] font-semibold text-text">{d.historico.comentariosPorPeca === null ? "—" : decimal(d.historico.comentariosPorPeca, 1)}</div>
                </div>
                <div>
                  <div className="text-muted">Anexos por peça</div>
                  <div className="mt-1 text-[20px] font-semibold text-text">{d.historico.anexosPorPeca === null ? "—" : decimal(d.historico.anexosPorPeca, 1)}</div>
                  <div className="text-faint">versões de arte, referências</div>
                </div>
                <div>
                  <div className="text-muted">Prazo remarcado</div>
                  <div className="mt-1 text-[20px] font-semibold text-text">{plural(d.historico.comPrazoRemarcado, "peça", "peças")}</div>
                  <div className="text-faint">{plural(d.historico.remarcacoes, "mudança", "mudanças")} no total</div>
                </div>
                <div>
                  <div className="text-muted">Reabertas</div>
                  <div className="mt-1 text-[20px] font-semibold text-text">{plural(d.historico.reabertas, "peça", "peças")}</div>
                  <div className="text-faint">concluídas e depois desmarcadas</div>
                </div>
              </div>
            ) : (
              <Vazio>O histórico das peças não foi lido.</Vazio>
            )}
          </Cartao>
        </div>
      </Secao>

      {/* ---------------------------------------------------- tipos e pedidos */}
      <Secao numero={proximo()} titulo="Tipos e pedidos" subtitulo="Pela etiqueta da peça e por quem criou a tarefa">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2">
          <Cartao titulo="Peças por tipo" nota="Pela etiqueta da tarefa. Uma peça com duas etiquetas (FEED e STORY) conta nas duas.">
            {tipos.length ? (
              <>
                <Segmentada partes={tipos.map((t) => ({ rotulo: t.rotulo, valor: t.valor }))} />
                <ul className="mt-4 space-y-1 border-t border-line pt-3 text-[12px]">
                  {p.porTipo.slice(0, 8).map((t) => (
                    <li key={t.rotulo} className="flex justify-between gap-3">
                      <span className="text-dim">{t.rotulo}</span>
                      <span className="tabular-nums text-muted">no prazo: {pctOuTraco(t.noPrazoPct)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <Vazio>Nenhuma peça entregue no período.</Vazio>
            )}
          </Cartao>
          <Cartao titulo="Quem pediu" nota="Quem criou no Asana as tarefas das peças entregues no período.">
            {d.solicitantes.length ? (
              <BarrasH
                cor={SERIE[3]}
                itens={d.solicitantes.slice(0, 10).map((s) => ({ rotulo: s.nome, valor: s.n, texto: plural(s.n, "peça", "peças") }))}
              />
            ) : (
              <Vazio>Sem peças no período.</Vazio>
            )}
          </Cartao>
        </div>
      </Secao>

      <p className="mt-10 border-t border-line pt-4 text-[11px] leading-relaxed text-faint">
        Como se conta: cada tarefa do projeto é uma peça; as subtarefas são as etapas, classificadas pelo nome (DEMANDAR,
        ARTE, ALTERAÇÃO, REELS/EDIÇÃO, LEGENDA, APROVAÇÃO, PUBLICAÇÃO…). “No prazo” compara a conclusão com o prazo da própria
        tarefa ou subtarefa, com a hora quando existe e 15 min de tolerância (sem hora, vale até o fim do dia). Horários em
        Brasília.
      </p>
    </article>
  );
}
