"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, Loader2 } from "lucide-react";
import {
  PRESETS_ATIV,
  hojeBR,
  periodoDoPreset,
  presetDoPeriodo,
  situacaoExibida,
  type AcaoTela,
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
    <div className="flex flex-wrap items-center gap-2 print:hidden">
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
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (de && ate) ir({ de, ate });
        }}
      >
        <CalendarRange className="h-4 w-4 text-muted" />
        <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className="field w-[9.5rem] py-1.5 text-[12.5px]" aria-label="De" />
        <span className="text-[12px] text-muted">até</span>
        <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="field w-[9.5rem] py-1.5 text-[12.5px]" aria-label="Até" />
        <button type="submit" className="btn-ghost py-1.5 text-[12px]">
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
      className="field w-auto max-w-[14rem] py-1.5 text-[12.5px]"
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
/* Abas da Ativação                                                            */
/* -------------------------------------------------------------------------- */

const ABAS = [
  { href: "/ativacao", rotulo: "Painel" },
  { href: "/ativacao/acoes", rotulo: "Ações" },
  { href: "/ativacao/agenda", rotulo: "Agenda" },
  { href: "/ativacao/pendencias", rotulo: "Pendências" },
  { href: "/ativacao/relatorio", rotulo: "Relatório para a marca" },
  { href: "/ativacao/cadastros", rotulo: "Cadastros" },
];

export function AbasAtivacao({ aprovacoes }: { aprovacoes: number }) {
  const pathname = usePathname();
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto print:hidden">
      {ABAS.map((a) => {
        const ativa = a.href === "/ativacao" ? pathname === "/ativacao" : pathname.startsWith(a.href);
        return (
          <Link
            key={a.href}
            href={a.href}
            className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] transition ${
              ativa ? "border-accent font-medium text-text" : "border-transparent text-muted hover:text-text"
            }`}
          >
            {a.rotulo}
            {a.href === "/ativacao/pendencias" && aprovacoes > 0 && (
              <span className="rounded-full bg-warn px-1.5 py-0.5 text-[10px] font-semibold text-ink" title="Ações aguardando aprovação">
                {aprovacoes}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
