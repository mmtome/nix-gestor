"use client";

/**
 * Dashboard de resultados — a folha inteira, igual na tela e no PDF.
 *
 * As seções seguem a ordem do relatório mensal (visão geral, evolução,
 * conteúdo, destaques, stories, audiência, comunidade, Direct), com cada
 * número comparado ao período anterior do mesmo tamanho. Na impressão,
 * cada seção grande começa numa página A4 paisagem nova.
 */

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Info, Minus } from "lucide-react";
import { Symbol } from "@/components/brand/Logo";
import { compacto, decimal, duracao, numero, porcento } from "@/lib/relatorio";
import { DIAS_CURTOS } from "@/lib/direct";
import {
  dataCurta,
  diaDe,
  diaMes,
  periodoPorExtenso,
  variacao,
  type DadosPainel,
  type Par,
  type PostPainel,
} from "@/lib/painel";
import {
  BarrasH,
  Colunas,
  ColunasEmPar,
  Evolucao,
  Legenda,
  MapaDeCalor,
  SERIE,
  COR_ANTERIOR,
  Segmentada,
} from "./graficosPainel";

/* ------------------------------------------------------------- formatação */

type Tipo = "n" | "c" | "pct" | "x" | "min";

function formatar(v: number, tipo: Tipo) {
  switch (tipo) {
    case "n":
      return numero(v);
    case "c":
      return Math.abs(v) >= 100_000 ? compacto(v) : numero(v);
    case "pct":
      return porcento(v, 2);
    case "x":
      return `${decimal(v, 2)}×`;
    case "min":
      return duracao(v);
  }
}

const BOM = "#6FDCA5";
const RUIM = "#F2856B";

/** Variação contra o período anterior: seta + sinal + cor (a cor nunca sozinha). */
function Delta({ par, tipo, bomSe = "sobe" }: { par: Par; tipo: Tipo; bomSe?: "sobe" | "desce" }) {
  // Taxa compara em pontos percentuais; o resto, em %.
  const emPontos = tipo === "pct";
  const x = emPontos
    ? par.atual !== null && par.anterior !== null
      ? par.atual - par.anterior
      : null
    : variacao(par);
  if (x === null) return <span className="text-faint">sem comparação</span>;

  const estavel = emPontos ? Math.abs(x) < 0.05 : Math.abs(x) < 0.5;
  const subiu = x > 0;
  const bom = bomSe === "sobe" ? subiu : !subiu;
  const cor = estavel ? "#A093AB" : bom ? BOM : RUIM;
  const Icone = estavel ? Minus : subiu ? ArrowUp : ArrowDown;
  const texto = estavel
    ? "estável"
    : emPontos
      ? `${subiu ? "+" : "−"}${decimal(Math.abs(x), 2)} p.p.`
      : Math.abs(x) >= 1000
        ? `${subiu ? "+" : "−"}${numero(Math.abs(x))}%`
        : `${subiu ? "+" : "−"}${decimal(Math.abs(x), 1)}%`;

  return (
    <span className="inline-flex items-center gap-0.5 font-semibold tabular-nums" style={{ color: cor }}>
      <Icone className="h-3.5 w-3.5" strokeWidth={2.5} />
      {texto}
    </span>
  );
}

/* ----------------------------------------------------------------- blocos */

function Secao({
  numero: n,
  titulo,
  subtitulo,
  children,
}: {
  numero: string;
  titulo: string;
  subtitulo?: string;
  children: React.ReactNode;
}) {
  // No PDF as seções correm uma atrás da outra: só os cartões não se partem.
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

function Cartao({
  titulo,
  nota,
  children,
  className = "",
}: {
  titulo?: string;
  nota?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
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

function Kpi({
  rotulo,
  par,
  tipo = "c",
  bomSe = "sobe",
  dica,
  detalhe,
}: {
  rotulo: string;
  par: Par;
  tipo?: Tipo;
  bomSe?: "sobe" | "desce";
  dica?: string;
  detalhe?: React.ReactNode;
}) {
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
      <div className="mt-2 text-[27px] font-semibold leading-none tracking-tight text-text">
        {par.atual === null ? "—" : formatar(par.atual, tipo)}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-2.5 text-[11.5px]">
        <Delta par={par} tipo={tipo} bomSe={bomSe} />
        {par.anterior !== null && <span className="text-faint">antes {formatar(par.anterior, tipo)}</span>}
      </div>
      {detalhe && <div className="mt-1 text-[11.5px] text-muted">{detalhe}</div>}
    </div>
  );
}

/** Número pequeno, sem comparação (stories, Direct, comunidade). */
function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="card evitar-quebra p-4">
      <div className="text-[12px] font-medium text-muted">{rotulo}</div>
      <div className="mt-2 text-[24px] font-semibold leading-none tracking-tight text-text">{valor}</div>
      {detalhe && <div className="mt-2 text-[11.5px] text-muted">{detalhe}</div>}
    </div>
  );
}

/** A tabela por trás de um gráfico — só na tela (no PDF os números já estão nos rótulos e listas). */
function VerNumeros({ cabecalho, linhas }: { cabecalho: string[]; linhas: (string | number)[][] }) {
  return (
    <details className="mt-3 print:hidden">
      <summary className="cursor-pointer select-none text-[11.5px] text-faint transition hover:text-muted">Ver números</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-md border border-line">
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 bg-surface text-left text-muted">
            <tr>
              {cabecalho.map((c, i) => (
                <th key={c} className={`px-3 py-1.5 font-medium ${i ? "text-right" : ""}`}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => (
              <tr key={i} className="border-t border-line">
                {l.map((v, j) => (
                  <td key={j} className={`px-3 py-1 ${j ? "text-right tabular-nums text-text" : "text-dim"}`}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-[12.5px] text-muted">{children}</p>;
}

/* ------------------------------------------------------------- destaques */

function Miniatura({ post, valor, rotuloValor, tom }: { post: PostPainel; valor: number; rotuloValor: string; tom: "alta" | "baixa" }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <figure className="evitar-quebra flex min-w-0 flex-col gap-2">
      <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-line bg-surface">
        {!falhou ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.imagem} alt="" className="h-full w-full object-cover" onError={() => setFalhou(true)} />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[linear-gradient(135deg,#8013A8_0%,#2a1235_100%)] text-[12px] font-semibold uppercase tracking-[0.14em] text-white/80">
            {post.formato}
          </div>
        )}
        <span
          className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums ${
            tom === "alta" ? "bg-brand text-white" : "bg-[#120d16]/85 text-dim"
          }`}
        >
          {compacto(valor)} {rotuloValor}
        </span>
      </div>
      <figcaption className="min-w-0">
        <div className="text-[11px] uppercase tracking-[0.1em] text-muted">
          {post.formato} · {diaMes(diaDe(post.data))}
        </div>
        <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-dim">{post.legenda || "Sem legenda"}</p>
      </figcaption>
    </figure>
  );
}

function FaixaDestaques({
  titulo,
  posts,
  campo,
  rotuloValor,
}: {
  titulo: string;
  posts: PostPainel[];
  campo: "views" | "interacoes";
  rotuloValor: string;
}) {
  const unicos = posts.filter((p) => !p.repetido);
  const ordem = [...unicos].sort((a, b) => b[campo] - a[campo]);
  const top = ordem.slice(0, 3);
  const piores = ordem.length >= 5 ? ordem.slice(-2).reverse() : [];
  return (
    <Cartao titulo={titulo}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-5 print:grid-cols-5">
        <div className="flex flex-col sm:col-span-3 print:col-span-3">
          <div className="grid flex-1 grid-cols-3 gap-2 sm:gap-4 print:gap-4">
            {top.map((p) => (
              <Miniatura key={p.id} post={p} valor={p[campo]} rotuloValor={rotuloValor} tom="alta" />
            ))}
          </div>
          <span className="mt-3 text-[11px] uppercase tracking-[0.12em] text-faint">Mais fortes</span>
        </div>
        <div className="flex flex-col border-t border-line pt-4 sm:col-span-2 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0 print:col-span-2 print:border-l print:border-t-0 print:pl-4 print:pt-0">
          <div className="grid flex-1 grid-cols-2 gap-2 sm:gap-4 print:gap-4">
            {piores.length ? (
              piores.map((p) => <Miniatura key={p.id} post={p} valor={p[campo]} rotuloValor={rotuloValor} tom="baixa" />)
            ) : (
              <p className="col-span-2 self-center text-[12px] text-muted">Os menos fortes aparecem a partir de 5 posts no período.</p>
            )}
          </div>
          <span className="mt-3 text-[11px] uppercase tracking-[0.12em] text-faint">Menos fortes</span>
        </div>
      </div>
    </Cartao>
  );
}

const COLUNAS_POSTS = [
  { k: "data", rotulo: "Data" },
  { k: "views", rotulo: "Visualizações" },
  { k: "interacoes", rotulo: "Interações" },
  { k: "curtidas", rotulo: "Curtidas" },
  { k: "comentarios", rotulo: "Comentários" },
  { k: "compartilhamentos", rotulo: "Compart." },
  { k: "salvos", rotulo: "Salvos" },
] as const;

type ColunaPost = (typeof COLUNAS_POSTS)[number]["k"];

type SomaPosts = Pick<PostPainel, "views" | "interacoes" | "curtidas" | "comentarios" | "compartilhamentos" | "salvos"> & { n: number };

function TabelaPosts({ posts, total }: { posts: PostPainel[]; total: SomaPosts | null }) {
  const [ordem, setOrdem] = useState<{ k: ColunaPost; desc: boolean }>({ k: "views", desc: true });
  const lista = useMemo(() => {
    const l = [...posts].sort((a, b) =>
      ordem.k === "data" ? a.data.localeCompare(b.data) : (a[ordem.k] as number) - (b[ordem.k] as number),
    );
    return ordem.desc ? l.reverse() : l;
  }, [posts, ordem]);

  return (
    <div className="card overflow-hidden">
      <table className="w-full text-[12.5px]">
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-4 py-2.5 text-left font-medium">Post</th>
            {COLUNAS_POSTS.map((c) => (
              <th key={c.k} className="px-3 py-2.5 text-right font-medium">
                <button
                  onClick={() => setOrdem((o) => ({ k: c.k, desc: o.k === c.k ? !o.desc : true }))}
                  className={`inline-flex items-center gap-1 transition hover:text-text ${ordem.k === c.k ? "text-text" : ""}`}
                >
                  {c.rotulo}
                  {ordem.k === c.k && (ordem.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lista.map((p) => (
            <tr key={p.id} className="evitar-quebra border-t border-line">
              <td className="px-4 py-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-[72px] shrink-0 text-[10.5px] uppercase tracking-[0.08em] text-muted">{p.formato}</span>
                  <span className="min-w-0 max-w-[420px] truncate text-dim" title={p.legenda}>
                    {p.legenda || "Sem legenda"}
                  </span>
                  {p.turbinado && (
                    <span
                      className="shrink-0 rounded-full border border-line px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.06em] text-dim"
                      title="Teve anúncio: os números ao lado são só a parte orgânica."
                    >
                      Turbinado · só orgânico
                    </span>
                  )}
                  {p.link && (
                    <a href={p.link} target="_blank" rel="noreferrer" className="shrink-0 text-faint hover:text-accent print:hidden" title="Abrir no Instagram">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-muted">{diaMes(diaDe(p.data))}</td>
              {(["views", "interacoes", "curtidas", "comentarios", "compartilhamentos", "salvos"] as const).map((k) => (
                <td key={k} className={`px-3 py-2 text-right tabular-nums ${k === ordem.k ? "font-semibold text-text" : "text-dim"}`}>
                  {numero(p[k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {total && (
          <tfoot className="evitar-quebra border-t border-line bg-surface">
            <tr>
              <td className="px-4 py-2.5 font-semibold text-text">Total dos {numero(total.n)} posts</td>
              <td />
              {(["views", "interacoes", "curtidas", "comentarios", "compartilhamentos", "salvos"] as const).map((k) => (
                <td key={k} className="px-3 py-2.5 text-right font-semibold tabular-nums text-text">
                  {numero(total[k])}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ folha */

export function Painel({ d, projeto }: { d: DadosPainel; projeto: string }) {
  const { k } = d;
  // Montado à mão (Brasília = UTC−3): toLocaleString muda entre servidor e navegador.
  const local = new Date(new Date(d.geradoEm).getTime() - 3 * 3600_000).toISOString();
  const quando = `${dataCurta(local.slice(0, 10))} às ${local.slice(11, 16)}`;
  const porQue = d.granularidade === "dia" ? "por dia" : d.granularidade === "semana" ? "por semana" : "por mês";
  const titulo = (de: string, ate: string) => (de === ate ? dataCurta(de) : `${dataCurta(de)} a ${dataCurta(ate)}`);

  const temAlcanceDiario = d.serie.some((p) => p.alcance !== null);
  const pontosEvolucao = d.serie.map((p) => ({
    rotulo: p.rotulo,
    titulo: titulo(p.de, p.ate),
    valor: temAlcanceDiario ? p.alcance : p.viewsPosts,
    anterior: temAlcanceDiario ? p.alcanceAnterior : null,
    marcas: p.posts,
    extras: p.stories ? [{ nome: "stories", valor: numero(p.stories) }] : [],
  }));
  const novos = d.serie.filter((p) => p.novosSeguidores !== null);

  const interacoes = [
    { rotulo: "Curtidas", par: k.curtidas },
    { rotulo: "Comentários", par: k.comentarios },
    { rotulo: "Compartilhamentos", par: k.compartilhamentos },
    { rotulo: "Salvos", par: k.salvos },
    { rotulo: "Respostas a stories", par: k.respostasStories },
  ].filter((x) => x.par.atual !== null);

  // Soma só dos posts publicados no período: não bate com os totais da conta,
  // que incluem stories e posts antigos. Só com a lista de posts completa.
  const somaPosts =
    k.posts.atual !== null && d.posts.length
      ? d.posts.reduce(
          (s, p) => ({
            n: s.n + 1,
            curtidas: s.curtidas + p.curtidas,
            comentarios: s.comentarios + p.comentarios,
            compartilhamentos: s.compartilhamentos + p.compartilhamentos,
            salvos: s.salvos + p.salvos,
            interacoes: s.interacoes + p.interacoes,
            views: s.views + p.views,
          }),
          { n: 0, curtidas: 0, comentarios: 0, compartilhamentos: 0, salvos: 0, interacoes: 0, views: 0 },
        )
      : null;

  // O gráfico tem 4 cores: do 4º tipo em diante vira "Outros", com os nomes (antes sumiam).
  const tiposDeView =
    d.viewsPorTipo.length <= SERIE.length
      ? d.viewsPorTipo
      : [
          ...d.viewsPorTipo.slice(0, SERIE.length - 1),
          {
            rotulo: `Outros (${d.viewsPorTipo.slice(SERIE.length - 1).map((v) => v.rotulo).join(", ")})`,
            valor: d.viewsPorTipo.slice(SERIE.length - 1).reduce((s, v) => s + v.valor, 0),
          },
        ];
  /** Visualizações de stories no total da conta (número da Meta, não a soma story a story). */
  const storiesNaConta = d.viewsPorTipo.find((v) => v.rotulo === "Stories")?.valor ?? null;

  const notaDelta = (p: Par) => {
    const x = variacao(p);
    if (x === null) return undefined;
    return `${x >= 0 ? "+" : "−"}${decimal(Math.abs(x), 1)}%`;
  };

  const st = d.stories;
  const dir = d.direct;
  const com = d.comunidade;
  const aud = d.audiencia;
  const temAudiencia = aud.idades.length || aud.generos.length || aud.cidades.length || aud.horarios.length;

  let n = 0;
  const proximo = () => String(++n).padStart(2, "0");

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
              <Symbol className="h-4 w-4" /> Dashboard de resultados · Instagram
            </div>
            <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-tight">{projeto}</h1>
            <div className="mt-1 text-[14px] text-dim">
              @{d.conta.username}
              {d.conta.seguidoresHoje !== null && (
                <> · {numero(d.conta.seguidoresHoje)} seguidores em {dataCurta(local.slice(0, 10))}</>
              )}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[19px] font-semibold first-letter:uppercase">{periodoPorExtenso(d.periodo)}</div>
            <div className="mt-0.5 text-[12.5px] text-dim">
              {d.dias} {d.dias === 1 ? "dia" : "dias"} · comparado com {titulo(d.anterior.de, d.anterior.ate)}
            </div>
            <div className="mt-1 text-[11.5px] text-muted">Dados da API da Meta · gerado em {quando}</div>
          </div>
        </div>
      </header>

      {/* ---------------------------------------------------- visão geral */}
      <Secao numero={proximo()} titulo="Visão geral" subtitulo={`Variações contra os ${d.dias} dias anteriores`}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4 print:grid-cols-4">
          <div
            className="card evitar-quebra relative flex flex-col overflow-hidden p-6 lg:col-span-2 lg:row-span-2 print:col-span-2 print:row-span-2"
            style={{ background: "linear-gradient(160deg, #2a1235 0%, #1e1725 70%)" }}
          >
            <span className="text-[12.5px] font-medium text-dim">Visualizações</span>
            <div className="mt-3 text-[60px] font-semibold leading-none tracking-tight text-text">
              {k.visualizacoes.atual === null ? "—" : numero(k.visualizacoes.atual)}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
              <Delta par={k.visualizacoes} tipo="n" />
              {k.visualizacoes.anterior !== null && (
                <span className="text-muted">antes {numero(k.visualizacoes.anterior)}</span>
              )}
            </div>
            <div className="mt-auto grid grid-cols-2 gap-4 border-t border-line pt-4 text-[12px]">
              <div>
                <div className="text-muted">Frequência</div>
                <div className="mt-1 text-[17px] font-semibold text-text">
                  {k.frequencia.atual === null ? "—" : `${decimal(k.frequencia.atual, 2)}×`}
                </div>
                <div className="text-faint">visualizações por conta alcançada</div>
              </div>
              <div>
                <div className="text-muted">Formato com mais interações</div>
                <div className="mt-1 text-[17px] font-semibold text-text">{d.formatoTop ?? "—"}</div>
                <div className="text-faint">média por post no período</div>
              </div>
            </div>
          </div>
          <Kpi rotulo="Alcance" par={k.alcance} dica="Contas diferentes que viram o conteúdo." />
          <Kpi rotulo="Contas engajadas" par={k.engajadas} dica="Contas que curtiram, comentaram, salvaram, compartilharam ou responderam." />
          <Kpi
            rotulo="Interações"
            par={k.interacoes}
            dica="Na conta inteira: posts, reels e stories, inclusive em posts publicados antes do período."
            detalhe="na conta inteira, com stories"
          />
          <Kpi
            rotulo="Taxa de engajamento"
            par={k.taxaEngajamento}
            tipo="pct"
            dica="Contas engajadas ÷ alcance."
            detalhe={
              k.taxaEngajamento.atual !== null && k.engajadas.atual !== null && k.alcance.atual !== null
                ? `${numero(k.engajadas.atual)} engajadas ÷ ${numero(k.alcance.atual)} alcançadas`
                : k.taxaEngajamento.atual !== null
                  ? "interações ÷ contas alcançadas"
                  : undefined
            }
          />
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
          <Kpi
            rotulo={`Seguidores em ${dataCurta(d.periodo.ate)}`}
            par={k.seguidoresFim}
            tipo="n"
            dica="No fim do período. O número de hoje está na capa."
            detalhe="no fim do período"
          />
          <Kpi
            rotulo="Saldo de seguidores"
            par={k.saldo}
            tipo="n"
            detalhe={
              k.ganhos.atual !== null ? (
                <>
                  <span className="text-dim">+{numero(k.ganhos.atual)}</span> novos ·{" "}
                  <span className="text-dim">−{numero(k.perdidos.atual ?? 0)}</span> saíram
                </>
              ) : undefined
            }
          />
          <Kpi rotulo="Crescimento" par={k.crescimento} tipo="pct" dica="Saldo ÷ seguidores no início do período." />
          <Kpi rotulo="Cliques no link da bio" par={k.cliquesLink} tipo="n" />
        </div>

        {d.leitura.length > 0 && (
          <div className="card evitar-quebra mt-3 p-5">
            <h3 className="text-[13.5px] font-semibold">O que os números dizem</h3>
            <ul className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2 text-[13px] leading-relaxed text-dim lg:grid-cols-2 print:grid-cols-2">
              {d.leitura.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Secao>

      {/* ------------------------------------------------------- evolução */}
      <Secao numero={proximo()} titulo="Evolução no período" subtitulo={`Um ponto ${porQue}`}>
        <Cartao
          titulo={temAlcanceDiario ? `Alcance ${porQue}` : `Visualizações dos posts publicados ${porQue}`}
          nota={
            temAlcanceDiario
              ? d.granularidade === "dia"
                ? "Contas alcançadas em cada dia, com o mesmo dia do período anterior ao fundo."
                : "Soma do alcance diário da faixa — a mesma conta pode contar em mais de um dia."
              : "A Meta não deu o alcance dia a dia; a curva usa as visualizações dos posts de cada dia."
          }
        >
          <div className="mb-3">
            <Legenda
              itens={[
                { nome: temAlcanceDiario ? "Este período" : "Visualizações", cor: SERIE[0], tipo: "linha" },
                ...(temAlcanceDiario ? [{ nome: "Período anterior", cor: COR_ANTERIOR, tipo: "linha" as const }] : []),
                { nome: "Posts publicados", cor: SERIE[1], tipo: "ponto" },
              ]}
            />
          </div>
          <Evolucao
            id="evolucao"
            pontos={pontosEvolucao}
            nome={temAlcanceDiario ? "alcance" : "visualizações"}
            nomeAnterior={temAlcanceDiario ? "período anterior" : undefined}
            nomeMarcas="posts"
          />
          <VerNumeros
            cabecalho={["Faixa", temAlcanceDiario ? "Alcance" : "Visualizações", "Período anterior", "Posts", "Stories"]}
            linhas={pontosEvolucao.map((p, i) => [
              p.titulo,
              p.valor === null ? "—" : numero(p.valor),
              p.anterior == null ? "—" : numero(p.anterior),
              numero(p.marcas ?? 0),
              numero(d.serie[i].stories),
            ])}
          />
        </Cartao>

        {novos.length > 1 && (
          <Cartao
            className="mt-3"
            titulo="Novos seguidores por dia"
            nota={
              novos[0].de > d.periodo.de
                ? `Começa em ${dataCurta(novos[0].de)}: a Meta só guarda este número para os últimos 30 dias.`
                : "A Meta só guarda este número para os últimos 30 dias."
            }
          >
            <Colunas
              W={1000}
              H={220}
              nome="novos seguidores"
              itens={novos.map((p) => ({ rotulo: p.rotulo, titulo: titulo(p.de, p.ate), valor: p.novosSeguidores ?? 0 }))}
            />
          </Cartao>
        )}
      </Secao>

      {/* ------------------------------------------------------- conteúdo */}
      <Secao numero={proximo()} titulo="Conteúdo e interações">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
          <Kpi
            rotulo="Posts publicados"
            par={k.posts}
            tipo="n"
            detalhe={
              k.posts.atual !== null
                ? `${numero(k.reels.atual ?? 0)} reels · ${numero(k.carrosseis.atual ?? 0)} carrosséis · ${numero(k.fotos.atual ?? 0)} fotos e vídeos`
                : undefined
            }
          />
          <Kpi rotulo="Visualizações por post" par={k.mediaViewPost} dica="Média dos posts publicados no período." />
          <Kpi rotulo="Interações por post" par={k.mediaInterPost} />
          <Kpi rotulo="Visualizações por reels" par={k.mediaViewReels} />
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2">
          <Cartao
            titulo="Interações por tipo"
            nota="Na conta inteira no período: inclui stories e posts publicados antes dele. Variação contra o período anterior."
          >
            {interacoes.length ? (
              <>
                <BarrasH
                  itens={interacoes.map((x) => ({
                    rotulo: x.rotulo,
                    valor: x.par.atual ?? 0,
                    nota: notaDelta(x.par),
                  }))}
                />
                {somaPosts && (
                  <p className="mt-4 border-t border-line pt-3 text-[11.5px] leading-relaxed text-muted">
                    Só nos {numero(somaPosts.n)} posts publicados no período (a soma da tabela de posts):{" "}
                    <span className="text-dim">
                      {numero(somaPosts.curtidas)} curtidas · {numero(somaPosts.comentarios)} comentários ·{" "}
                      {numero(somaPosts.compartilhamentos)} compartilhamentos · {numero(somaPosts.salvos)} salvos ·{" "}
                      {numero(somaPosts.interacoes)} interações
                    </span>
                    .
                  </p>
                )}
              </>
            ) : (
              <Vazio>A Meta não deu as interações do período.</Vazio>
            )}
          </Cartao>
          <Cartao
            titulo="Visualizações por tipo de conteúdo"
            nota="De onde vieram as visualizações da conta no período, inclusive as pagas (Anúncios), quando houve."
          >
            {tiposDeView.length ? (
              <Segmentada partes={tiposDeView} formatar={(v) => compacto(v)} />
            ) : (
              <Vazio>A Meta não deu a divisão por tipo neste período.</Vazio>
            )}
          </Cartao>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3 print:grid-cols-3">
          <Cartao titulo="Interações por post, por formato" nota="Média de cada formato no período.">
            {d.formatos.length ? (
              <BarrasH
                cor={SERIE[0]}
                itens={d.formatos.map((f) => ({
                  rotulo: `${f.rotulo} (${f.posts})`,
                  valor: f.interacoes,
                  nota: `· ${compacto(f.views)} views`,
                }))}
              />
            ) : (
              <Vazio>Nenhum post no período.</Vazio>
            )}
          </Cartao>
          <Cartao titulo="Melhores dias para postar" nota="Média de interações por post, pelo dia da publicação.">
            {d.diasSemana.some((x) => x.posts) ? (
              <Colunas
                W={360}
                H={230}
                nome="interações por post"
                itens={d.diasSemana.map((x) => ({
                  rotulo: x.rotulo.slice(0, 3),
                  titulo: `${x.rotulo} · ${numero(x.posts)} posts`,
                  valor: x.interacoes,
                  extras: [{ nome: "views por post", valor: numero(x.views) }],
                }))}
              />
            ) : (
              <Vazio>Nenhum post no período.</Vazio>
            )}
          </Cartao>
          <Cartao titulo="Melhores horários para postar" nota="Média de interações por post, pela hora da publicação.">
            {d.faixasHorario.some((x) => x.posts) ? (
              <Colunas
                W={360}
                H={230}
                nome="interações por post"
                itens={d.faixasHorario.map((x) => ({
                  rotulo: x.rotulo.replace(/^(Madrugada|Manhã|Tarde|Noite).*$/, "$1"),
                  titulo: `${x.rotulo} · ${numero(x.posts)} posts`,
                  valor: x.interacoes,
                  extras: [{ nome: "views por post", valor: numero(x.views) }],
                }))}
              />
            ) : (
              <Vazio>Nenhum post no período.</Vazio>
            )}
          </Cartao>
        </div>
      </Secao>

      {/* ------------------------------------------------------ destaques */}
      <Secao
        numero={proximo()}
        titulo="Destaques do período"
        subtitulo={d.posts.length ? `${numero(d.posts.length)} posts publicados` : undefined}
      >
        {d.posts.length >= 2 ? (
          <div className="grid gap-3">
            <FaixaDestaques titulo="Por visualizações" posts={d.posts} campo="views" rotuloValor="views" />
            <FaixaDestaques titulo="Por interações" posts={d.posts} campo="interacoes" rotuloValor="interações" />
          </div>
        ) : (
          <Vazio>Os destaques aparecem a partir de 2 posts no período.</Vazio>
        )}
        {d.posts.length > 0 && (
          <div className="mt-3">
            <h3 className="text-[13.5px] font-semibold">Todos os posts do período</h3>
            <p className="mb-2 mt-0.5 text-[11.5px] text-muted">
              Números de cada post na data em que o dashboard foi gerado, só a parte orgânica: o que veio de anúncio não entra no
              post (a API do Instagram não soma). Por isso o total da tabela fica abaixo dos totais da conta, que também têm
              stories e posts antigos.
            </p>
            <TabelaPosts posts={d.posts} total={somaPosts} />
          </div>
        )}
      </Secao>

      {/* ------------------------------------------------ stories e audiência */}
      <Secao
        numero={proximo()}
        titulo="Stories"
        subtitulo={st.coletaDesde ? `Guardados pela coleta automática desde ${dataCurta(st.coletaDesde)}` : undefined}
      >
        {st.total ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6 print:grid-cols-6">
              <Kpi rotulo="Stories publicados" par={k.stories} tipo="n" />
              <Kpi rotulo="Visualizações por story" par={k.mediaViewStories} />
              <Numero
                rotulo="Visualizações"
                valor={formatar(st.views, "c")}
                detalhe={
                  storiesNaConta
                    ? `soma story a story · na conta: ${compacto(storiesNaConta)}`
                    : "soma story a story"
                }
              />
              <Numero rotulo="Alcance somado" valor={formatar(st.alcance, "c")} detalhe="soma do alcance de cada story" />
              <Numero rotulo="Respostas" valor={numero(st.respostas)} />
              <Numero rotulo="Interações" valor={numero(st.interacoes)} detalhe={`${numero(st.compartilhamentos)} compartilhamentos`} />
            </div>
            {storiesNaConta !== null && (
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                A soma story a story fica abaixo das visualizações de stories da conta ({compacto(storiesNaConta)}, na divisão por
                tipo). São dois números da Meta, contados de formas diferentes. A coleta também lê cada story até 12 h antes
                de ele sair do ar, então as últimas visualizações podem ficar de fora.
              </p>
            )}
          </>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto] print:grid-cols-[1fr_auto]">
            <Vazio>
              {st.coletaDesde
                ? "Nenhum story guardado neste período."
                : d.conta.conectadaEm && d.conta.conectadaEm > d.periodo.ate
                  ? `A API da Meta só dá os números de cada story nas 24 h em que ele fica no ar, e esta conta foi conectada ao gestor em ${dataCurta(d.conta.conectadaEm)}, depois deste período. Por isso não há números story a story aqui; no app do Instagram eles continuam aparecendo.`
                  : "A coleta automática ainda não guardou stories desta conta. A API da Meta só dá os números de cada story nas 24 h em que ele fica no ar."}
            </Vazio>
            {storiesNaConta !== null && (
              <Numero
                rotulo="Visualizações de stories na conta"
                valor={formatar(storiesNaConta, "c")}
                detalhe="total da Meta para o período"
              />
            )}
          </div>
        )}
      </Secao>

      {temAudiencia ? (
        <Secao numero={proximo()} titulo="Audiência" subtitulo="Retrato de hoje: a Meta não guarda o histórico da audiência">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 print:grid-cols-3">
            <Cartao titulo="Idade">
              {aud.idades.length ? (
                <BarrasH itens={aud.idades.map((f) => ({ rotulo: f.rotulo, valor: f.pct }))} formatar={(v) => porcento(v, 1)} />
              ) : (
                <Vazio>A Meta só dá a demografia com 100+ seguidores.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Gênero">
              {aud.generos.length ? (
                <Segmentada partes={aud.generos.map((f) => ({ rotulo: f.rotulo, valor: f.pct }))} formatar={(v) => porcento(v, 1)} />
              ) : (
                <Vazio>Sem dados de gênero.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Cidades">
              {aud.cidades.length ? (
                <BarrasH itens={aud.cidades.map((f) => ({ rotulo: f.rotulo, valor: f.pct }))} formatar={(v) => porcento(v, 1)} />
              ) : (
                <Vazio>Sem dados de cidade.</Vazio>
              )}
            </Cartao>
          </div>
          {aud.horarios.length > 1 && (
            <Cartao className="mt-3" titulo="Seguidores online por hora" nota="Média dos últimos 30 dias, no horário de Brasília.">
              <Evolucao
                id="horarios"
                altura={240}
                nome="seguidores online"
                pontos={aud.horarios.map((h) => ({
                  rotulo: `${h.hora}h`,
                  titulo: `Das ${h.hora}h às ${h.hora + 1}h`,
                  valor: h.valor,
                }))}
              />
            </Cartao>
          )}
        </Secao>
      ) : null}

      {/* ------------------------------------------------------ comunidade */}
      {com && (
        <Secao
          numero={proximo()}
          titulo="Comunidade"
          subtitulo={
            com.postsLidos < com.postsNoPeriodo
              ? `Comentários dos ${com.postsLidos} posts mais comentados (de ${com.postsNoPeriodo})`
              : "Comentários nos posts do período, sem os da própria conta"
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-5">
            <Numero rotulo="Comentários" valor={numero(com.comentarios)} />
            <Numero rotulo="Pessoas que comentaram" valor={numero(com.pessoas)} />
            <Numero
              rotulo="Respondidos pela conta"
              valor={com.comentarios ? porcento((com.respondidos / com.comentarios) * 100, 0) : "—"}
              detalhe={`${numero(com.respondidos)} comentários`}
            />
            <Numero rotulo="Perguntas" valor={numero(com.perguntas)} />
            <Numero
              rotulo="Tempo de resposta"
              valor={com.tempoRespostaMin === null ? "—" : duracao(com.tempoRespostaMin)}
              detalhe="mediana até a primeira resposta"
            />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3 print:grid-cols-3">
            <Cartao titulo="Quem mais comentou">
              {com.topPessoas.length ? (
                <BarrasH itens={com.topPessoas.slice(0, 8).map((p) => ({ rotulo: `@${p.rotulo}`, valor: p.n }))} />
              ) : (
                <Vazio>Sem comentários.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Palavras e emojis mais usados">
              {com.palavras.length || com.emojis.length ? (
                <div>
                  <div className="flex flex-wrap gap-1.5">
                    {com.palavras.slice(0, 18).map((p, i) => (
                      <span
                        key={p.rotulo}
                        className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-dim"
                        style={{ fontSize: `${Math.max(11.5, 16 - i * 0.35)}px` }}
                        title={`${numero(p.n)} vezes`}
                      >
                        {p.rotulo} <span className="text-[10.5px] tabular-nums text-muted">{numero(p.n)}</span>
                      </span>
                    ))}
                  </div>
                  {com.emojis.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-3 border-t border-line pt-3">
                      {com.emojis.slice(0, 8).map((e) => (
                        <span key={e.rotulo} className="flex items-center gap-1 text-[20px]" title={`${numero(e.n)} vezes`}>
                          {e.rotulo}
                          <span className="text-[11px] tabular-nums text-muted">{numero(e.n)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <Vazio>Sem comentários.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Comentários mais curtidos">
              {com.maisCurtidos.length ? (
                <ul className="flex flex-col gap-3">
                  {com.maisCurtidos.slice(0, 3).map((c) => (
                    <li key={c.usuario + c.texto} className="border-l-2 border-accent/60 pl-3">
                      <p className="line-clamp-3 text-[12.5px] leading-snug text-dim">“{c.texto}”</p>
                      <p className="mt-1 text-[11px] text-muted">
                        @{c.usuario} · {numero(c.curtidas)} curtidas
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio>Sem comentários curtidos.</Vazio>
              )}
            </Cartao>
          </div>
        </Secao>
      )}

      {/* ---------------------------------------------------------- Direct */}
      {dir && (
        <Secao
          numero={proximo()}
          titulo="Direct"
          subtitulo={dir.parcial ? "Parte do período é anterior à coleta contínua (só as 20 últimas mensagens de cada conversa)" : "Mensagens guardadas pela coleta automática"}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6 print:grid-cols-6">
            <Kpi rotulo="Mensagens recebidas" par={k.directRecebidas} tipo="n" />
            <Kpi rotulo="Conversas" par={k.directConversas} tipo="n" />
            <Numero rotulo="Mensagens enviadas" valor={numero(dir.resumo.enviadas)} />
            <Numero rotulo="Pessoas" valor={numero(dir.resumo.pessoas)} detalhe={`${numero(dir.resumo.iniciadasPeloPublico)} conversas abertas pelo público`} />
            <Numero
              rotulo="Tempo de resposta"
              valor={dir.resumo.respostas.medianaMin === null ? "—" : duracao(dir.resumo.respostas.medianaMin)}
              detalhe="mediana"
            />
            <Numero rotulo="Sem resposta" valor={numero(dir.resumo.semResposta)} detalhe="conversas em que o público ficou sem retorno" />
          </div>

          <Cartao className="mt-3" titulo={`Mensagens ${porQue}`}>
            <div className="mb-3">
              <Legenda
                itens={[
                  { nome: "Recebidas", cor: SERIE[0], tipo: "barra" },
                  { nome: "Enviadas pela conta", cor: SERIE[2], tipo: "barra" },
                ]}
              />
            </div>
            <ColunasEmPar
              nomes={["recebidas", "enviadas"]}
              itens={d.serie.map((p) => ({ rotulo: p.rotulo, titulo: titulo(p.de, p.ate), a: p.recebidas, b: p.enviadas }))}
            />
            <VerNumeros
              cabecalho={["Faixa", "Recebidas", "Enviadas"]}
              linhas={d.serie.map((p) => [titulo(p.de, p.ate), numero(p.recebidas), numero(p.enviadas)])}
            />
          </Cartao>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2">
            <Cartao titulo="Quando as mensagens chegam" nota="Mensagens recebidas por dia da semana e hora, no horário de Brasília.">
              <MapaDeCalor mapa={dir.resumo.mapa} dias={DIAS_CURTOS} />
            </Cartao>
            <Cartao titulo="Tempo até a resposta" nota="Cada vez que o público escreveu, quanto a conta levou para responder.">
              {dir.resumo.respostas.faixas.length ? (
                <BarrasH cor={SERIE[2]} itens={dir.resumo.respostas.faixas.map((f) => ({ rotulo: f.rotulo, valor: f.n }))} />
              ) : (
                <Vazio>Sem respostas no período.</Vazio>
              )}
            </Cartao>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3 print:grid-cols-3">
            <Cartao titulo="Assuntos" nota="Conversas por tema, pelas palavras das mensagens.">
              {dir.resumo.assuntos.length ? (
                <BarrasH itens={dir.resumo.assuntos.slice(0, 8).map((a) => ({ rotulo: a.rotulo, valor: a.conversas }))} />
              ) : (
                <Vazio>Sem assuntos identificados.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Dúvidas" nota={`${numero(dir.resumo.duvidas.total)} perguntas no período.`}>
              {dir.resumo.duvidas.frequentes.length ? (
                <ul className="flex flex-col gap-2 text-[12.5px]">
                  {dir.resumo.duvidas.frequentes.map((f) => (
                    <li key={f.texto} className="flex items-baseline justify-between gap-3 border-b border-line pb-2 last:border-0">
                      <span className="text-dim">“{f.texto}”</span>
                      <span className="shrink-0 tabular-nums text-muted">{numero(f.pessoas)} pessoas</span>
                    </li>
                  ))}
                </ul>
              ) : dir.resumo.duvidas.temas.length ? (
                <BarrasH cor={SERIE[1]} itens={dir.resumo.duvidas.temas.slice(0, 6).map((t) => ({ rotulo: t.rotulo, valor: t.n }))} />
              ) : (
                <Vazio>Nenhuma pergunta repetida por 3 pessoas ou mais.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="O que o público manda">
              <ul className="grid grid-cols-2 gap-x-4 gap-y-3 text-[12px]">
                {[
                  ["Fotos e vídeos", dir.resumo.interacoes.midias],
                  ["Áudios", dir.resumo.interacoes.audios],
                  ["Posts compartilhados", dir.resumo.interacoes.compartilhamentos],
                  ["Respostas a stories", dir.resumo.interacoes.respostasStory],
                  ["Menções em stories", dir.resumo.interacoes.mencoesStory],
                  ["Figurinhas", dir.resumo.interacoes.figurinhas],
                ].map(([r, v]) => (
                  <li key={r as string}>
                    <div className="text-[19px] font-semibold text-text">{numero(v as number)}</div>
                    <div className="text-muted">{r}</div>
                  </li>
                ))}
              </ul>
            </Cartao>
          </div>
        </Secao>
      )}

      {/* ---------------------------------------------------------- notas */}
      <footer className="evitar-quebra mt-10 border-t border-line pt-4 text-[11.5px] leading-relaxed text-muted">
        {d.avisos.length > 0 && (
          <>
            <div className="mb-1 font-semibold text-dim">Notas sobre os dados</div>
            <ul className="mb-3 list-disc space-y-0.5 pl-4">
              {d.avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </>
        )}
        <div className="flex items-center gap-2 text-faint">
          <Symbol className="h-3.5 w-3.5" /> NIX Gestor · os números da Meta podem atrasar até 48 h.
        </div>
      </footer>
    </article>
  );
}
