"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, ChevronRight, Loader2 } from "lucide-react";
import { mudarSituacao, tratarOcorrencia } from "@/actions/ativacao";
import { TIPOS_PENDENCIA, mostrarDia, type Pendencia } from "@/lib/ativacao/regras";
import { Erro } from "./pecas";

/* Central de pendências: o que exige ação, da mais urgente para a menos. */

const COR_PRIORIDADE = { 1: "#FF6B6B", 2: "#FFAB00", 3: "#A093AB" } as const;
const NOME_PRIORIDADE = { 1: "Urgente", 2: "Importante", 3: "Conferir" } as const;

export function Pendencias({ lista, admin }: { lista: Pendencia[]; admin: boolean }) {
  const router = useRouter();
  const [tipo, setTipo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  const contagem = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of lista) m.set(p.tipo, (m.get(p.tipo) ?? 0) + 1);
    return m;
  }, [lista]);
  const visiveis = tipo ? lista.filter((p) => p.tipo === tipo) : lista;

  function rodar(chave: string, fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) {
    setErro(null);
    setOcupado(chave);
    iniciar(async () => {
      const r = await fn();
      setOcupado(null);
      if (r.ok) router.refresh();
      else setErro(r.erro);
    });
  }

  if (!lista.length) {
    return (
      <div className="mx-auto mt-10 max-w-md text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-ok" />
        <p className="mt-3 text-[15px] font-semibold">Nada pendente</p>
        <p className="mt-1 text-[12.5px] text-muted">Aprovações, equipe, check-ins, fotos e ocorrências estão em dia.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {TIPOS_PENDENCIA.filter((t) => contagem.get(t)).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTipo(tipo === t ? "" : t)}
            className={`card px-3 py-2.5 text-left transition ${tipo === t ? "border-accent bg-brand-soft" : "hover:border-faint"}`}
          >
            <div className="text-[20px] font-semibold tabular-nums">{contagem.get(t)}</div>
            <div className="text-[11.5px] leading-tight text-dim">{t}</div>
          </button>
        ))}
      </div>
      {tipo && (
        <button type="button" onClick={() => setTipo("")} className="mt-2 text-[12px] text-accent hover:underline">
          Mostrar todas as {lista.length}
        </button>
      )}
      {erro && (
        <div className="mt-3">
          <Erro>{erro}</Erro>
        </div>
      )}

      <ul className="mt-4 space-y-2">
        {visiveis.map((p) => (
          <li key={p.chave} className="card flex flex-wrap items-center gap-3 px-3.5 py-3" style={{ boxShadow: `inset 3px 0 0 ${COR_PRIORIDADE[p.prioridade]}` }}>
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide"
              style={{ color: COR_PRIORIDADE[p.prioridade], background: `${COR_PRIORIDADE[p.prioridade]}1f` }}
            >
              {NOME_PRIORIDADE[p.prioridade]}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">{p.titulo}</div>
              <div className="text-[12px] text-muted">
                <span className="text-dim">{p.tipo}</span> · {p.acaoTitulo} · {mostrarDia(p.dia, true)}
              </div>
              <div className="text-[12px] text-dim">{p.detalhe}</div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {ocupado === p.chave && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
              {p.ocorrenciaId && (
                <button type="button" className="btn-ghost py-1.5 text-[12px]" onClick={() => rodar(p.chave, () => tratarOcorrencia({ id: p.ocorrenciaId!, resposta: "" }))}>
                  <Check className="h-3.5 w-3.5" /> Tratada
                </button>
              )}
              {admin && p.tipo === "Aguardando aprovação" && (
                <button type="button" className="btn-primary py-1.5 text-[12px]" onClick={() => rodar(p.chave, () => mudarSituacao({ id: p.acaoId, comando: "aprovar" }))}>
                  <Check className="h-3.5 w-3.5" /> Aprovar
                </button>
              )}
              <Link href={`/ativacao/acoes/${p.acaoId}`} className="btn-ghost py-1.5 text-[12px]">
                Abrir <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
