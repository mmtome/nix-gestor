"use client";

/**
 * Gráficos do dashboard de resultados, em SVG e HTML puros.
 *
 * Como no deck do relatório, nada de Recharts: o dashboard vira PDF pela
 * impressão do navegador, e gráfico que mede o container em runtime sai
 * cortado ou em branco na página. SVG com viewBox fixo imprime igual à tela.
 *
 * A camada de hover (dica com o valor) só existe na tela; todo valor que ela
 * mostra também está num rótulo, na tabela de posts ou no "Ver números".
 *
 * Paleta validada para o fundo escuro (#1E1725) com o validador do dataviz:
 * faixa de luminosidade, croma mínimo, separação para daltonismo e contraste.
 */

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { compacto, numero } from "@/lib/relatorio";

/* Ordem fixa das séries — nunca pela posição no ranking. */
export const SERIE = ["#B06BDB", "#C88500", "#2FA08C", "#E0600A"] as const;
/** Período anterior: cinza, para a comparação não competir com o atual. */
export const COR_ANTERIOR = "#76697F";
const GRADE = "#352a40";
const EIXO = "#A093AB";
const FUNDO = "#1E1725";
/** Texto dentro de um bloco colorido: todas as cores da série pedem o escuro. */
const TEXTO_SOBRE_COR = "#15101A";

type Formatar = (n: number) => string;

/** Régua com números redondos: 4 faixas até um teto "bonito". */
function escala(max: number, partes = 4) {
  if (!(max > 0)) return { teto: partes, passo: 1 };
  const bruto = max / partes;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  // Só passos inteiros: o eixo mostra inteiros, e passos de 0,25 ou 2,5 viravam "0, 0, 1, 1, 1" ou "0, 3, 5, 8".
  const passo = Math.max(1, [1, 2, 2.5, 5, 10].map((f) => f * mag).find((p) => p >= bruto && Number.isInteger(p)) ?? 10 * mag);
  // O teto é o primeiro múltiplo do passo acima do máximo: sem faixa vazia sobrando.
  return { teto: Math.max(passo, Math.ceil(max / passo) * passo), passo };
}

/** Eixo: inteiro abaixo de 10 mil, compacto acima — um estilo por eixo. */
const rotuloEixo = (teto: number) => (v: number) => (teto >= 10_000 ? compacto(v) : numero(v));

/* -------------------------------------------------------------------------- */
/* Dica (tooltip)                                                              */
/* -------------------------------------------------------------------------- */

export type LinhaDica = { cor?: string; tipo?: "linha" | "ponto"; valor: string; nome: string };

function Dica({ x, titulo, linhas }: { x: number; titulo: string; linhas: LinhaDica[] }) {
  // Perto das bordas a dica cresce para dentro, não para fora do cartão.
  const ancora = x < 18 ? "0%" : x > 82 ? "-100%" : "-50%";
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border border-line bg-[#120d16]/95 px-3 py-2 shadow-xl print:hidden"
      style={{ left: `${x}%`, transform: `translateX(${ancora})` }}
      role="status"
    >
      <div className="mb-1 text-[11px] text-muted">{titulo}</div>
      {linhas.map((l) => (
        <div key={l.nome} className="flex items-center gap-2 text-[12px] leading-5">
          {l.cor &&
            (l.tipo === "ponto" ? (
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.cor }} />
            ) : (
              <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: l.cor }} />
            ))}
          <span className="font-semibold tabular-nums text-text">{l.valor}</span>
          <span className="text-muted">{l.nome}</span>
        </div>
      ))}
    </div>
  );
}

/** Legenda: chave do mesmo formato da marca (linha para linha, quadrado para barra). */
export function Legenda({ itens }: { itens: { nome: string; cor: string; tipo: "linha" | "barra" | "ponto" }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted">
      {itens.map((i) => (
        <span key={i.nome} className="inline-flex items-center gap-1.5">
          {i.tipo === "linha" ? (
            <span className="h-0.5 w-4 rounded-full" style={{ background: i.cor }} />
          ) : i.tipo === "ponto" ? (
            <span className="h-2 w-2 rounded-full" style={{ background: i.cor }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.cor }} />
          )}
          {i.nome}
        </span>
      ))}
    </div>
  );
}

/** Navegação pelo teclado nos gráficos com hover (setas, Home, End). */
function useFoco(n: number) {
  const [i, setI] = useState<number | null>(null);
  const tecla = (e: KeyboardEvent) => {
    if (!n) return;
    const atual = i ?? -1;
    const prox =
      e.key === "ArrowRight" ? Math.min(n - 1, atual + 1)
      : e.key === "ArrowLeft" ? Math.max(0, atual < 0 ? n - 1 : atual - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? n - 1
      : e.key === "Escape" ? null
      : undefined;
    if (prox === undefined) return;
    e.preventDefault();
    setI(prox);
  };
  return { i, setI, tecla };
}

/* -------------------------------------------------------------------------- */
/* Evolução — área do período, linha do período anterior e marcas de posts      */
/* -------------------------------------------------------------------------- */

export type PontoEvolucao = {
  rotulo: string;
  /** Título da dica: a data por extenso da faixa. */
  titulo: string;
  valor: number | null;
  anterior?: number | null;
  /** Quantidade de algo que aconteceu no ponto (posts publicados). */
  marcas?: number;
  extras?: { nome: string; valor: string }[];
};

export function Evolucao({
  pontos,
  nome,
  nomeAnterior,
  nomeMarcas,
  cor = SERIE[0],
  formatar = numero,
  altura = 300,
  id,
}: {
  pontos: PontoEvolucao[];
  nome: string;
  nomeAnterior?: string;
  nomeMarcas?: string;
  cor?: string;
  formatar?: Formatar;
  altura?: number;
  /** Prefixo único dos ids do SVG (gradiente). */
  id: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const { i, setI, tecla } = useFoco(pontos.length);
  const n = pontos.length;
  if (!n) return null;

  const temMarcas = !!nomeMarcas && pontos.some((p) => (p.marcas ?? 0) > 0);
  const W = 1000;
  const H = altura;
  const M = { top: 30, right: 26, bottom: temMarcas ? 74 : 44, left: 58 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;

  const valores = pontos.flatMap((p) => [p.valor ?? 0, p.anterior ?? 0]);
  const { teto, passo } = escala(Math.max(...valores, 1));
  const eixo = rotuloEixo(teto);
  const x = (k: number) => M.left + (n === 1 ? iw / 2 : (k / (n - 1)) * iw);
  const y = (v: number) => M.top + ih - (v / teto) * ih;
  const base = M.top + ih;

  /** Caminho que pula os buracos (dia sem número) em vez de inventar zero. */
  const caminho = (pega: (p: PontoEvolucao) => number | null | undefined) => {
    let d = "";
    let aberto = false;
    pontos.forEach((p, k) => {
      const v = pega(p);
      if (v === null || v === undefined) {
        aberto = false;
        return;
      }
      d += `${aberto ? "L" : "M"}${x(k).toFixed(1)},${y(v).toFixed(1)} `;
      aberto = true;
    });
    return d.trim();
  };

  const linha = caminho((p) => p.valor);
  const linhaAnt = nomeAnterior ? caminho((p) => p.anterior) : "";
  const comValor = pontos.map((p, k) => ({ p, k })).filter(({ p }) => p.valor !== null);
  // A área liga só os pontos com número (um buraco no meio vira reta, não um degrau até zero).
  const area =
    comValor.length > 1
      ? `M${x(comValor[0].k)},${base} ` +
        comValor.map(({ p, k }) => `L${x(k).toFixed(1)},${y(p.valor!).toFixed(1)}`).join(" ") +
        ` L${x(comValor.at(-1)!.k)},${base} Z`
      : "";
  const pico = comValor.reduce<{ p: PontoEvolucao; k: number } | null>(
    (a, b) => (!a || (b.p.valor ?? 0) > (a.p.valor ?? 0) ? b : a),
    null,
  );
  const ultimo = comValor.at(-1);

  const passoX = Math.max(1, Math.ceil(n / 9));
  const maxMarcas = Math.max(...pontos.map((p) => p.marcas ?? 0), 1);
  const yMarcas = H - 22;

  const mover = (e: PointerEvent) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const k = n === 1 ? 0 : Math.round(((px - M.left) / iw) * (n - 1));
    setI(Math.max(0, Math.min(n - 1, k)));
  };

  const atual = i !== null ? pontos[i] : null;
  // O rótulo do pico é curto ("21 mil"); a dica dá o número inteiro.
  const curto = (v: number) => (v >= 10_000 ? compacto(v) : formatar(v));

  return (
    <div className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full outline-none"
        role="img"
        aria-label={`${nome}: evolução no período`}
        tabIndex={0}
        onKeyDown={tecla}
        onBlur={() => setI(null)}
      >
        <defs>
          <linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={cor} stopOpacity="0.28" />
            <stop offset="1" stopColor={cor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {Array.from({ length: Math.round(teto / passo) + 1 }, (_, k) => k * passo).map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke={GRADE} strokeWidth="1" />
            <text x={M.left - 10} y={y(v) + 4} textAnchor="end" fontSize="12" fill={EIXO} className="tabular-nums">
              {eixo(v)}
            </text>
          </g>
        ))}

        {pontos.map((p, k) =>
          k % passoX === 0 ? (
            <text key={k} x={x(k)} y={base + 22} textAnchor="middle" fontSize="12" fill={EIXO}>
              {p.rotulo}
            </text>
          ) : null,
        )}

        {area && <path d={area} fill={`url(#${id}-area)`} />}
        {linhaAnt && (
          <path d={linhaAnt} fill="none" stroke={COR_ANTERIOR} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" opacity="0.9" />
        )}
        {linha && <path d={linha} fill="none" stroke={cor} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {comValor.length === 1 && (
          <circle cx={x(comValor[0].k)} cy={y(comValor[0].p.valor!)} r="5" fill={cor} stroke={FUNDO} strokeWidth="2" />
        )}

        {/* Pico: o único número escrito dentro do gráfico. */}
        {pico && (pico.p.valor ?? 0) > 0 && (
          <g>
            <circle cx={x(pico.k)} cy={y(pico.p.valor!)} r="5.5" fill={cor} stroke={FUNDO} strokeWidth="2" />
            <text
              x={Math.min(Math.max(x(pico.k), M.left + 40), W - M.right - 40)}
              y={y(pico.p.valor!) - 13}
              textAnchor="middle"
              fontSize="14"
              fontWeight="600"
              fill="#F3EEF6"
            >
              {curto(pico.p.valor!)}
            </text>
          </g>
        )}
        {ultimo && pico && ultimo.k !== pico.k && ultimo.k === n - 1 && (
          <circle cx={x(ultimo.k)} cy={y(ultimo.p.valor!)} r="4.5" fill={cor} stroke={FUNDO} strokeWidth="2" />
        )}

        {temMarcas && (
          <g>
            <line x1={M.left} x2={W - M.right} y1={yMarcas} y2={yMarcas} stroke={GRADE} strokeWidth="1" />
            <text x={M.left - 10} y={yMarcas + 4} textAnchor="end" fontSize="12" fill={EIXO}>
              posts
            </text>
            {pontos.map((p, k) =>
              p.marcas ? (
                <circle
                  key={k}
                  cx={x(k)}
                  cy={yMarcas}
                  r={4 + 4 * Math.sqrt(p.marcas / maxMarcas)}
                  fill={SERIE[1]}
                  stroke={FUNDO}
                  strokeWidth="2"
                />
              ) : null,
            )}
          </g>
        )}

        {atual && i !== null && (
          <g className="print:hidden">
            <line x1={x(i)} x2={x(i)} y1={M.top - 6} y2={base} stroke="#cfc4d6" strokeOpacity="0.45" strokeWidth="1" />
            {atual.anterior !== null && atual.anterior !== undefined && nomeAnterior && (
              <circle cx={x(i)} cy={y(atual.anterior)} r="4.5" fill={COR_ANTERIOR} stroke={FUNDO} strokeWidth="2" />
            )}
            {atual.valor !== null && <circle cx={x(i)} cy={y(atual.valor)} r="5.5" fill={cor} stroke={FUNDO} strokeWidth="2" />}
          </g>
        )}

        <rect
          x={M.left - 12}
          y={0}
          width={iw + 24}
          height={H}
          fill="transparent"
          onPointerMove={mover}
          onPointerLeave={() => setI(null)}
          className="print:hidden"
        />
      </svg>

      {atual && i !== null && (
        <Dica
          x={(x(i) / W) * 100}
          titulo={atual.titulo}
          linhas={[
            { cor, valor: atual.valor === null ? "—" : formatar(atual.valor), nome },
            ...(nomeAnterior
              ? [{ cor: COR_ANTERIOR, valor: atual.anterior == null ? "—" : formatar(atual.anterior), nome: nomeAnterior }]
              : []),
            ...(nomeMarcas ? [{ cor: SERIE[1], tipo: "ponto" as const, valor: numero(atual.marcas ?? 0), nome: nomeMarcas }] : []),
            ...(atual.extras ?? []).map((e) => ({ valor: e.valor, nome: e.nome })),
          ]}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Colunas — uma série (dias da semana, faixas de horário, seguidores por dia)  */
/* -------------------------------------------------------------------------- */

/** Coluna com o topo arredondado e a base reta, crescendo da linha de base. */
function coluna(x: number, yTopo: number, w: number, base: number) {
  const h = base - yTopo;
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  return `M${x},${base} V${yTopo + r} Q${x},${yTopo} ${x + r},${yTopo} H${x + w - r} Q${x + w},${yTopo} ${x + w},${yTopo + r} V${base} Z`;
}

export type ItemColuna = { rotulo: string; titulo?: string; valor: number; extras?: { nome: string; valor: string }[] };

export function Colunas({
  itens,
  nome,
  cor = SERIE[0],
  formatar = numero,
  W = 600,
  H = 240,
}: {
  itens: ItemColuna[];
  nome: string;
  cor?: string;
  formatar?: Formatar;
  W?: number;
  H?: number;
}) {
  const { i, setI, tecla } = useFoco(itens.length);
  const n = itens.length;
  if (!n) return null;

  const M = { top: 30, right: 10, bottom: 34, left: 48 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const { teto, passo } = escala(Math.max(...itens.map((it) => it.valor), 1));
  const eixo = rotuloEixo(teto);
  const banda = iw / n;
  const w = Math.min(banda * 0.62, 34);
  const y = (v: number) => M.top + ih - (v / teto) * ih;
  const base = M.top + ih;
  const maior = itens.reduce((a, b, k) => (b.valor > itens[a].valor ? k : a), 0);
  const passoX = Math.max(1, Math.ceil(n / 12));
  const atual = i !== null ? itens[i] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full outline-none"
        role="img"
        aria-label={nome}
        tabIndex={0}
        onKeyDown={tecla}
        onBlur={() => setI(null)}
      >
        {Array.from({ length: Math.round(teto / passo) + 1 }, (_, k) => k * passo).map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke={GRADE} strokeWidth="1" />
            <text x={M.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill={EIXO}>
              {eixo(v)}
            </text>
          </g>
        ))}
        {itens.map((it, k) => {
          const cx = M.left + banda * k + banda / 2;
          const ativo = i === k;
          return (
            <g key={it.rotulo + k}>
              <path d={coluna(cx - w / 2, y(it.valor), w, base)} fill={cor} opacity={i === null || ativo ? 1 : 0.55} />
              {k === maior && it.valor > 0 && (
                <text x={cx} y={y(it.valor) - 8} textAnchor="middle" fontSize="13" fontWeight="600" fill="#F3EEF6">
                  {formatar(it.valor)}
                </text>
              )}
              {k % passoX === 0 && (
                <text x={cx} y={base + 20} textAnchor="middle" fontSize="12" fill={EIXO}>
                  {it.rotulo}
                </text>
              )}
              <rect
                x={M.left + banda * k}
                y={M.top - 10}
                width={banda}
                height={ih + 10}
                fill="transparent"
                onPointerEnter={() => setI(k)}
                onPointerLeave={() => setI(null)}
                className="print:hidden"
              />
            </g>
          );
        })}
      </svg>
      {atual && i !== null && (
        <Dica
          x={((M.left + banda * i + banda / 2) / W) * 100}
          titulo={atual.titulo ?? atual.rotulo}
          linhas={[{ cor, valor: formatar(atual.valor), nome }, ...(atual.extras ?? []).map((e) => ({ valor: e.valor, nome: e.nome }))]}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Colunas em par — duas séries lado a lado (Direct: recebidas e enviadas)      */
/* -------------------------------------------------------------------------- */

export function ColunasEmPar({
  itens,
  nomes,
  W = 1000,
  H = 260,
  formatar = numero,
  porQue = "por dia",
}: {
  itens: { rotulo: string; titulo: string; a: number; b: number }[];
  nomes: [string, string];
  W?: number;
  H?: number;
  /** Valor na dica (o eixo segue compacto). */
  formatar?: Formatar;
  /** Fim do rótulo de acessibilidade ("por dia", "por mês"…). */
  porQue?: string;
}) {
  const { i, setI, tecla } = useFoco(itens.length);
  const n = itens.length;
  if (!n) return null;

  const M = { top: 22, right: 10, bottom: 34, left: 52 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const { teto, passo } = escala(Math.max(...itens.flatMap((it) => [it.a, it.b]), 1));
  const eixo = rotuloEixo(teto);
  const banda = iw / n;
  // Duas colunas e o vão de 2 px entre elas cabem em ~70% da faixa.
  const w = Math.max(1.5, Math.min((banda * 0.7 - 2) / 2, 22));
  const y = (v: number) => M.top + ih - (v / teto) * ih;
  const base = M.top + ih;
  const passoX = Math.max(1, Math.ceil(n / 10));
  const atual = i !== null ? itens[i] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full outline-none"
        role="img"
        aria-label={`${nomes[0]} e ${nomes[1]} ${porQue}`}
        tabIndex={0}
        onKeyDown={tecla}
        onBlur={() => setI(null)}
      >
        {Array.from({ length: Math.round(teto / passo) + 1 }, (_, k) => k * passo).map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke={GRADE} strokeWidth="1" />
            <text x={M.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill={EIXO}>
              {eixo(v)}
            </text>
          </g>
        ))}
        {itens.map((it, k) => {
          const cx = M.left + banda * k + banda / 2;
          const apagado = i !== null && i !== k ? 0.5 : 1;
          return (
            <g key={k}>
              <path d={coluna(cx - w - 1, y(it.a), w, base)} fill={SERIE[0]} opacity={apagado} />
              <path d={coluna(cx + 1, y(it.b), w, base)} fill={SERIE[2]} opacity={apagado} />
              {k % passoX === 0 && (
                <text x={cx} y={base + 21} textAnchor="middle" fontSize="12" fill={EIXO}>
                  {it.rotulo}
                </text>
              )}
              <rect
                x={M.left + banda * k}
                y={M.top - 10}
                width={banda}
                height={ih + 10}
                fill="transparent"
                onPointerEnter={() => setI(k)}
                onPointerLeave={() => setI(null)}
                className="print:hidden"
              />
            </g>
          );
        })}
      </svg>
      {atual && i !== null && (
        <Dica
          x={((M.left + banda * i + banda / 2) / W) * 100}
          titulo={atual.titulo}
          linhas={[
            { cor: SERIE[0], tipo: "ponto", valor: formatar(atual.a), nome: nomes[0] },
            { cor: SERIE[2], tipo: "ponto", valor: formatar(atual.b), nome: nomes[1] },
          ]}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Barras horizontais finas — ranking com o valor na ponta                      */
/* -------------------------------------------------------------------------- */

export type ItemBarra = { rotulo: string; valor: number; texto?: string; nota?: string };

export function BarrasH({
  itens,
  cor = SERIE[0],
  formatar = numero,
  maximo,
}: {
  itens: ItemBarra[];
  cor?: string;
  formatar?: Formatar;
  /** Escala fixa (100 para porcentagens); sem ela, a maior barra enche a linha. */
  maximo?: number;
}) {
  const max = maximo ?? Math.max(...itens.map((i) => i.valor), 1);
  if (!itens.length) return null;
  return (
    <ul className="flex flex-col gap-2.5">
      {itens.map((it) => (
        <li key={it.rotulo} className="evitar-quebra" title={`${it.rotulo}: ${it.texto ?? formatar(it.valor)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="min-w-0 truncate text-dim">{it.rotulo}</span>
            <span className="shrink-0 font-semibold tabular-nums text-text">
              {it.texto ?? formatar(it.valor)}
              {it.nota && <span className="ml-1.5 font-normal text-muted">{it.nota}</span>}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-surface2">
            <div
              className="h-2 rounded-full"
              style={{ width: `${Math.max(it.valor > 0 ? 1.5 : 0, (it.valor / max) * 100)}%`, background: cor }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/* Barra segmentada alta — um todo dividido em partes                            */
/* -------------------------------------------------------------------------- */

export function Segmentada({
  partes,
  formatar = numero,
  duasColunas = false,
}: {
  partes: { rotulo: string; valor: number }[];
  formatar?: Formatar;
  duasColunas?: boolean;
}) {
  const [i, setI] = useState<number | null>(null);
  const soma = partes.reduce((s, p) => s + p.valor, 0);
  const visiveis = partes.filter((p) => p.valor > 0).slice(0, SERIE.length);
  if (!soma || !visiveis.length) return null;
  const pct = (v: number) => (v / soma) * 100;
  const fmtPct = (v: number) => `${pct(v).toLocaleString("pt-BR", { maximumFractionDigits: pct(v) < 10 ? 1 : 0 })}%`;

  return (
    <div>
      <div className="relative flex h-7 w-full gap-[2px]" role="img" aria-label={visiveis.map((p) => `${p.rotulo} ${fmtPct(p.valor)}`).join(", ")}>
        {visiveis.map((p, k) => (
          <div
            key={p.rotulo}
            className="flex h-full min-w-[3px] items-center overflow-visible rounded-[4px] px-2 text-[11.5px] font-semibold"
            style={{ width: `${pct(p.valor)}%`, background: SERIE[k], color: TEXTO_SOBRE_COR, opacity: i === null || i === k ? 1 : 0.6 }}
            onPointerEnter={() => setI(k)}
            onPointerLeave={() => setI(null)}
            title={`${p.rotulo}: ${formatar(p.valor)} (${fmtPct(p.valor)})`}
          >
            {pct(p.valor) >= 9 ? fmtPct(p.valor) : null}
          </div>
        ))}
      </div>
      <ul className={`mt-4 grid grid-cols-1 gap-x-5 gap-y-2.5 text-[12.5px] ${duasColunas ? "sm:grid-cols-2 print:grid-cols-2" : ""}`}>
        {visiveis.map((p, k) => (
          <li key={p.rotulo} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: SERIE[k] }} />
            <span className="min-w-0 flex-1 truncate text-dim">{p.rotulo}</span>
            <span className="font-semibold tabular-nums text-text">{formatar(p.valor)}</span>
            <span className="w-11 text-right tabular-nums text-muted">{fmtPct(p.valor)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Mapa de calor — mensagens por dia da semana × hora                            */
/* -------------------------------------------------------------------------- */

/** Uma cor só, do quase-fundo ao violeta claro: mais escuro = menos. */
function tom(f: number) {
  const de = [0x2b, 0x21, 0x35];
  const ate = [0xd0, 0x8c, 0xf0];
  const c = de.map((v, k) => Math.round(v + (ate[k] - v) * Math.pow(f, 0.8)));
  return `rgb(${c.join(",")})`;
}

export function MapaDeCalor({ mapa, dias, unidade = "mensagens" }: { mapa: number[][]; dias: string[]; unidade?: string }) {
  const [sel, setSel] = useState<{ d: number; h: number } | null>(null);
  const max = Math.max(...mapa.flat(), 1);
  return (
    <div className="relative">
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: "34px repeat(24, minmax(0, 1fr))" }}>
        {mapa.map((horas, d) => (
          <div key={d} className="contents">
            <span className="pr-1 text-right text-[11px] leading-[18px] text-muted">{dias[d]}</span>
            {horas.map((v, h) => (
              <div
                key={h}
                className="h-[18px] rounded-[3px]"
                style={{
                  background: v ? tom(v / max) : "#241b2c",
                  outline: sel && sel.d === d && sel.h === h ? "2px solid #F3EEF6" : undefined,
                }}
                onPointerEnter={() => setSel({ d, h })}
                onPointerLeave={() => setSel(null)}
                title={`${dias[d]}, ${h}h: ${numero(v)} ${unidade}`}
              />
            ))}
          </div>
        ))}
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="text-center text-[10px] text-faint">
            {h % 3 === 0 ? `${h}h` : ""}
          </span>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-2 text-[11px] text-muted">
        menos
        <span className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${tom(0.05)}, ${tom(1)})` }} />
        mais
      </div>
      {sel && (
        <Dica
          x={((34 + ((sel.h + 0.5) / 24) * 600) / 634) * 100}
          titulo={`${dias[sel.d]}, das ${sel.h}h às ${sel.h + 1}h`}
          linhas={[{ cor: SERIE[0], tipo: "ponto", valor: numero(mapa[sel.d][sel.h]), nome: unidade }]}
        />
      )}
    </div>
  );
}
