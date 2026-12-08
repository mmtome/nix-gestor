"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CalendarRange, Check, Copy, Download, Loader2, Lock, Search } from "lucide-react";
import { itemAtivo } from "./menu";
import {
  NOME_TIPO_PIX,
  PRESETS_ATIV,
  hojeBR,
  periodoDoPreset,
  presetDoPeriodo,
  situacaoExibida,
  type AcaoTela,
  type Pagamento,
  type Periodo,
} from "@/lib/ativacao/regras";

/* Peças comuns da aba Ativação. */

/** Selo da situação: ponto colorido + nome (a cor nunca vem sozinha). */
export function SeloSituacao({ acao, grande = false }: { acao: Pick<AcaoTela, "situacao" | "escalas">; grande?: boolean }) {
  const s = situacaoExibida(acao);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ${
        grande ? "px-2.5 py-1 text-[12px]" : "px-2 py-[2px] text-[11px]"
      }`}
      style={{ color: s.cor, backgroundColor: `${s.cor}1f` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.cor }} />
      {s.nome}
    </span>
  );
}

export function Secao({ titulo, subtitulo, acao, children }: { titulo: string; subtitulo?: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-7 first:mt-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-[12px] text-muted">{subtitulo}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function Cartao({ titulo, nota, children, className = "" }: { titulo?: string; nota?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={`card evitar-quebra p-4 ${className}`}>
      {titulo && <h3 className="text-[13px] font-semibold">{titulo}</h3>}
      {nota && <p className="mt-0.5 text-[11.5px] text-muted">{nota}</p>}
      <div className={titulo || nota ? "mt-3" : ""}>{children}</div>
    </div>
  );
}

/** Número grande com rótulo e uma linha de contexto. */
export function Kpi({ rotulo, valor, detalhe, cor, dica }: { rotulo: string; valor: string; detalhe?: React.ReactNode; cor?: string; dica?: string }) {
  return (
    <div className="card evitar-quebra px-4 py-3.5" title={dica}>
      <div className="text-[11.5px] text-muted">{rotulo}</div>
      <div className="mt-1 text-[22px] font-semibold leading-none tracking-tight tabular-nums" style={cor ? { color: cor } : undefined}>
        {valor}
      </div>
      {detalhe && <div className="mt-1.5 text-[11.5px] leading-snug text-dim">{detalhe}</div>}
    </div>
  );
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-[12.5px] text-muted">{children}</p>;
}

/** Mensagem de erro dos formulários. */
export function Erro({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="rounded-md border border-[#6b2530] bg-[#2a1216] px-3 py-2 text-[12px] text-[#ffb4b4]">{children}</p>;
}

export function Campo({ rotulo, dica, children, className = "" }: { rotulo: string; dica?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[12px] font-medium text-dim">{rotulo}</span>
      {children}
      {dica && <span className="mt-1 block text-[11px] leading-snug text-faint">{dica}</span>}
    </label>
  );
}

/** Botão destrutivo: o 1º clique pede confirmação, o 2º executa (sem confirm(), que trava o navegador). */
export function ConfirmarDuasVezes({
  rotulo,
  confirmar,
  onConfirmar,
  disabled,
}: {
  rotulo: React.ReactNode;
  confirmar: string;
  onConfirmar: () => void;
  disabled?: boolean;
}) {
  const [armado, setArmado] = useState(false);
  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 4000);
    return () => clearTimeout(t);
  }, [armado]);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => (armado ? (setArmado(false), onConfirmar()) : setArmado(true))}
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] transition disabled:opacity-50 ${
        armado ? "bg-[#5a1a22] font-semibold text-[#ffd0d0]" : "text-muted hover:bg-surface hover:text-[#ff8a8a]"
      }`}
    >
      {armado ? confirmar : rotulo}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Período na URL (?de=&ate=)                                                  */
/* -------------------------------------------------------------------------- */

export function BarraPeriodo({ periodo, children }: { periodo: Periodo; children?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const [pendente, iniciar] = useTransition();
  const [de, setDe] = useState(periodo.de);
  const [ate, setAte] = useState(periodo.ate);
  const hoje = hojeBR();
  const ativo = presetDoPeriodo(periodo, hoje);

  // Período trocado por fora (atalho, voltar do navegador): as datas acompanham.
  const [base, setBase] = useState(periodo);
  if (base.de !== periodo.de || base.ate !== periodo.ate) {
    setBase(periodo);
    setDe(periodo.de);
    setAte(periodo.ate);
  }

  function ir(p: Periodo) {
    const q = new URLSearchParams(busca.toString());
    q.set("de", p.de);
    q.set("ate", p.ate);
    iniciar(() => router.push(`${pathname}?${q.toString()}`));
  }

  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto print:hidden">
      <div className="flex flex-wrap gap-1">
        {PRESETS_ATIV.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => ir(periodoDoPreset(p.id, hoje))}
            className={`rounded-md px-2.5 py-1.5 text-[12px] transition ${
              ativo === p.id ? "bg-brand-soft font-semibold text-text" : "text-dim hover:bg-surface hover:text-text"
            }`}
          >
            {p.rotulo}
          </button>
        ))}
      </div>
      <form
        className="flex w-full items-center gap-1.5 sm:w-auto"
        onSubmit={(e) => {
          e.preventDefault();
          if (de && ate) ir({ de, ate });
        }}
      >
        <CalendarRange className="hidden h-4 w-4 shrink-0 text-muted sm:block" />
        <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className="field min-w-0 flex-1 px-2 py-1.5 text-[12.5px] sm:w-[9.5rem] sm:flex-none sm:px-3" aria-label="De" />
        <span className="text-[12px] text-muted">até</span>
        <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="field min-w-0 flex-1 px-2 py-1.5 text-[12.5px] sm:w-[9.5rem] sm:flex-none sm:px-3" aria-label="Até" />
        <button type="submit" className="btn-ghost shrink-0 py-1.5 text-[12px]">
          Ver
        </button>
      </form>
      {pendente && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
      {children}
    </div>
  );
}

/** Seletor que grava um parâmetro na URL (marca, evento, cidade…). */
export function FiltroUrl({ nome, rotulo, opcoes, valor }: { nome: string; rotulo: string; opcoes: { valor: string; rotulo: string }[]; valor: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const [, iniciar] = useTransition();
  return (
    <select
      aria-label={rotulo}
      value={valor}
      onChange={(e) => {
        const q = new URLSearchParams(busca.toString());
        if (e.target.value) q.set(nome, e.target.value);
        else q.delete(nome);
        iniciar(() => router.push(`${pathname}?${q.toString()}`));
      }}
      className="field w-full min-w-0 py-1.5 text-[12.5px] sm:w-auto sm:max-w-[14rem]"
    >
      <option value="">{rotulo}</option>
      {opcoes.map((o) => (
        <option key={o.valor} value={o.valor}>
          {o.rotulo}
        </option>
      ))}
    </select>
  );
}

/* -------------------------------------------------------------------------- */
/* Busca e filtros                                                             */
/* -------------------------------------------------------------------------- */

/** Campo de busca que grava ?busca= na URL (espera a pessoa parar de digitar). */
export function BuscaUrl({ valor, dica = "Buscar ação, local, cidade, pessoa…" }: { valor: string; dica?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const [, iniciar] = useTransition();
  const [texto, setTexto] = useState(valor);
  const [base, setBase] = useState(valor);
  if (base !== valor) {
    setBase(valor);
    setTexto(valor);
  }
  useEffect(() => {
    if (texto === valor) return;
    const t = setTimeout(() => {
      const q = new URLSearchParams(busca.toString());
      if (texto.trim()) q.set("busca", texto.trim());
      else q.delete("busca");
      iniciar(() => router.replace(`${pathname}?${q.toString()}`));
    }, 450);
    return () => clearTimeout(t);
  }, [texto, valor, busca, pathname, router]);
  return (
    <label className="relative col-span-2 block sm:col-span-1">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={dica}
        aria-label="Buscar"
        className="field w-full py-1.5 pl-8 text-[12.5px] sm:w-[16rem] sm:max-w-full"
      />
    </label>
  );
}

export type OpcoesFiltro = {
  marcas?: { valor: string; rotulo: string }[];
  eventos?: { valor: string; rotulo: string }[];
  projetos?: { valor: string; rotulo: string }[];
  cidades?: { valor: string; rotulo: string }[];
  pessoas?: { valor: string; rotulo: string }[];
};

/** Linha de filtros comuns: marca, evento, projeto, cidade e pessoa (só os que vierem). */
export function BarraFiltros({
  opcoes,
  filtros,
  busca,
  children,
}: {
  opcoes: OpcoesFiltro;
  filtros: { marca?: string; evento?: string; projeto?: string; cidade?: string; pessoa?: string; busca?: string };
  busca?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center print:hidden">
      {opcoes.projetos && <FiltroUrl nome="projeto" rotulo="Todos os projetos" opcoes={opcoes.projetos} valor={filtros.projeto ?? ""} />}
      {opcoes.eventos && <FiltroUrl nome="evento" rotulo="Todos os eventos" opcoes={opcoes.eventos} valor={filtros.evento ?? ""} />}
      {opcoes.marcas && <FiltroUrl nome="marca" rotulo="Todas as marcas" opcoes={opcoes.marcas} valor={filtros.marca ?? ""} />}
      {opcoes.cidades && <FiltroUrl nome="cidade" rotulo="Todas as cidades" opcoes={opcoes.cidades} valor={filtros.cidade ?? ""} />}
      {opcoes.pessoas && <FiltroUrl nome="pessoa" rotulo="Toda a equipe" opcoes={opcoes.pessoas} valor={filtros.pessoa ?? ""} />}
      {children}
      {busca !== undefined && <BuscaUrl valor={filtros.busca ?? ""} dica={busca || undefined} />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Planilha (CSV para o Excel)                                                  */
/* -------------------------------------------------------------------------- */

/** Baixa um CSV com ";" e BOM, que o Excel em português abre certo. */
export function baixarCsv(nome: string, cabecalho: string[], linhas: (string | number | null | undefined)[][]) {
  const celula = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return "";
    const t = typeof v === "number" ? String(v).replace(".", ",") : v;
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const texto = [cabecalho, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff" + texto], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome.endsWith(".csv") ? nome : `${nome}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Centavos como número para a planilha (1234,56). */
export const reaisCsv = (centavos: number | null | undefined) => (centavos === null || centavos === undefined ? "" : (centavos / 100).toFixed(2).replace(".", ","));

export function BotaoPlanilha({ onClick, rotulo = "Planilha" }: { onClick: () => void; rotulo?: string }) {
  return (
    <button type="button" onClick={onClick} className="btn-ghost print:hidden">
      <Download className="h-4 w-4" /> {rotulo}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Cabeçalho da Ativação (a navegação fica no menu lateral)                     */
/* -------------------------------------------------------------------------- */

export function CabecalhoAtivacao() {
  const pathname = usePathname();
  const item = itemAtivo(pathname);
  return (
    <div className="border-b border-line px-4 py-4 sm:px-6 print:hidden">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">Ativação</p>
      <h1 className="mt-0.5 text-[20px] font-semibold tracking-tight">{item.rotulo}</h1>
      <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">{item.sobre}</p>
    </div>
  );
}

/** Copia um texto (chave Pix, CPF) e mostra "Copiado" por um instante. */
export function BotaoCopiar({ texto, rotulo = "Copiar", titulo, className = "" }: { texto: string; rotulo?: string; titulo?: string; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border border-line px-2 py-1 text-[11.5px] text-dim transition hover:border-accent/50 hover:text-text print:hidden ${className}`}
      title={titulo ?? `Copiar ${texto}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setOk(true);
          setTimeout(() => setOk(false), 1800);
        } catch {
          /* sem permissão de área de transferência: o texto continua na tela para copiar à mão */
        }
      }}
    >
      {ok ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />} {ok ? "Copiado" : rotulo}
    </button>
  );
}

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Como pagar a pessoa: Pix (com botão de copiar), titular, CPF/CNPJ e banco. Só aparece para administrador. */
export function DadosPagamento({ p, nome }: { p: Pagamento | null | undefined; nome?: string }) {
  const temBanco = !!(p && (p.banco || p.agencia || p.conta));
  if (!p || (!p.pixChave && !p.documento && !p.titular && !temBanco)) {
    return (
      <p className="text-[12px] text-[#E8B04A]">
        Sem dados de pagamento{nome ? ` de ${nome.split(" ")[0]}` : ""}.{" "}
        <Link href="/ativacao/cadastros" className="text-accent hover:underline">
          Cadastrar o Pix
        </Link>
      </p>
    );
  }
  return (
    <div className="space-y-1.5 text-[12.5px]">
      {p.pixChave && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted">Pix{p.pixTipo ? ` (${NOME_TIPO_PIX[p.pixTipo]})` : ""}</span>
          <span className="min-w-0 break-all font-medium tabular-nums">{p.pixChave}</span>
          <BotaoCopiar texto={p.pixChave} rotulo="Copiar Pix" titulo="Copiar a chave Pix" />
        </div>
      )}
      {p.titular && (
        <div>
          <span className="text-muted">Titular</span> {p.titular}
        </div>
      )}
      {p.documento && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted">CPF/CNPJ</span>
          <span className="tabular-nums">{p.documento}</span>
          {p.documento !== p.pixChave && <BotaoCopiar texto={p.documento} titulo="Copiar o CPF/CNPJ" />}
        </div>
      )}
      {temBanco && (
        <div>
          <span className="text-muted">Banco</span> {[p.banco, p.agencia && `ag. ${p.agencia}`, p.conta && `conta ${p.conta}`].filter(Boolean).join(" · ")}
        </div>
      )}
      {p.atualizadoEm && (
        <p className="flex items-center gap-1 text-[11px] text-faint">
          <Lock className="h-3 w-3" /> Só administradores veem. Atualizado em {dataCurta(p.atualizadoEm)}
          {p.atualizadoPor ? ` por ${p.atualizadoPor.split(" ")[0]}` : ""}.
        </p>
      )}
    </div>
  );
}
