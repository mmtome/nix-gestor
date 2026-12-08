"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import {
  NOME_SITUACAO,
  SITUACOES,
  COR_SITUACAO,
  mostrarDia,
  nomeDiaDaSemana,
  nomeDoMes,
  situacaoExibida,
  somarDias,
  type AcaoTela,
} from "@/lib/ativacao/regras";
import type { Cadastros } from "@/lib/ativacao/dados";
import { SeloSituacao, Vazio } from "./pecas";

/* Agenda do mês: grade de segunda a domingo (no celular, lista por dia). */

const SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const MAX_NO_DIA = 3;

function mesVizinho(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function Agenda({
  mes,
  inicio,
  fim,
  acoes,
  cadastros,
  hoje,
}: {
  mes: string;
  inicio: string;
  fim: string;
  acoes: AcaoTela[];
  cadastros: Cadastros;
  hoje: string;
}) {
  const [marca, setMarca] = useState("");
  const [evento, setEvento] = useState("");
  const [pessoa, setPessoa] = useState("");
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const [a, m] = mes.split("-").map(Number);

  const visiveis = useMemo(
    () =>
      acoes.filter(
        (x) =>
          (!marca || x.marca?.id === marca) &&
          (!evento || x.evento?.id === evento) &&
          (!pessoa || x.escalas.some((e) => e.promotora.id === pessoa)),
      ),
    [acoes, marca, evento, pessoa],
  );
  const porDia = useMemo(() => {
    const mapa = new Map<string, AcaoTela[]>();
    for (const x of visiveis) mapa.set(x.dia, [...(mapa.get(x.dia) ?? []), x]);
    return mapa;
  }, [visiveis]);

  const dias: string[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) dias.push(d);
  const doMes = visiveis.filter((x) => x.dia.startsWith(mes));
  const diasComAcao = [...new Set(doMes.map((x) => x.dia))].sort();

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={`/ativacao/agenda?mes=${mesVizinho(mes, -1)}`} className="btn-ghost px-2" aria-label="Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <h2 className="min-w-[10rem] text-center text-[16px] font-semibold">
            {nomeDoMes(m).charAt(0).toUpperCase() + nomeDoMes(m).slice(1)} de {a}
          </h2>
          <Link href={`/ativacao/agenda?mes=${mesVizinho(mes, 1)}`} className="btn-ghost px-2" aria-label="Próximo mês">
            <ChevronRight className="h-4 w-4" />
          </Link>
          {mes !== hoje.slice(0, 7) && (
            <Link href="/ativacao/agenda" className="text-[12px] text-accent hover:underline">
              Este mês
            </Link>
          )}
          <span className="ml-2 text-[12px] text-muted">{doMes.length} ação(ões)</span>
        </div>
        <Link href={`/ativacao/acoes?nova=1&dia=${hoje.startsWith(mes) ? hoje : `${mes}-01`}`} className="btn-primary">
          <Plus className="h-4 w-4" /> Nova ação
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <select value={marca} onChange={(e) => setMarca(e.target.value)} className="field w-auto max-w-[13rem] py-1.5 text-[12.5px]" aria-label="Marca">
          <option value="">Todas as marcas</option>
          {cadastros.marcas.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome}
            </option>
          ))}
        </select>
        <select value={evento} onChange={(e) => setEvento(e.target.value)} className="field w-auto max-w-[13rem] py-1.5 text-[12.5px]" aria-label="Evento">
          <option value="">Todos os eventos</option>
          {cadastros.eventos.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome}
            </option>
          ))}
        </select>
        <select value={pessoa} onChange={(e) => setPessoa(e.target.value)} className="field w-auto max-w-[13rem] py-1.5 text-[12.5px]" aria-label="Pessoa da equipe">
          <option value="">Toda a equipe</option>
          {cadastros.promotoras.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted">
        {[...SITUACOES.filter((s) => s !== "reprovada"), "andamento" as const].map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: COR_SITUACAO[s] }} />
            {s === "andamento" ? "Em andamento" : NOME_SITUACAO[s]}
          </span>
        ))}
      </div>

      {/* Grade (tela média para cima) */}
      <div className="mt-3 hidden overflow-hidden rounded-[10px] border border-line md:block">
        <div className="grid grid-cols-7 bg-surface text-center text-[11.5px] font-medium text-muted">
          {SEMANA.map((d) => (
            <div key={d} className="py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 border-t border-line">
          {dias.map((d, i) => {
            const lista = porDia.get(d) ?? [];
            const fora = !d.startsWith(mes);
            const expandido = diaAberto === d;
            const mostrar = expandido ? lista : lista.slice(0, MAX_NO_DIA);
            return (
              <div
                key={d}
                className={`group min-h-[112px] border-line p-1.5 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${fora ? "bg-ink/40" : "bg-graphite"}`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] tabular-nums ${
                      d === hoje ? "bg-brand font-semibold text-white" : fora ? "text-faint" : "text-dim"
                    }`}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <Link
                    href={`/ativacao/acoes?nova=1&dia=${d}`}
                    className="rounded p-0.5 text-faint opacity-0 transition hover:bg-surface hover:text-text group-hover:opacity-100"
                    title={`Nova ação em ${mostrarDia(d)}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <ul className="space-y-1">
                  {mostrar.map((x) => {
                    const s = situacaoExibida(x);
                    return (
                      <li key={x.id}>
                        <Link
                          href={`/ativacao/acoes/${x.id}`}
                          className="block truncate rounded px-1.5 py-[3px] text-[11px] leading-tight transition hover:brightness-125"
                          style={{ background: `${s.cor}22`, boxShadow: `inset 2px 0 0 ${s.cor}` }}
                          title={`${x.inicio ?? ""} ${x.titulo} · ${x.marca?.nome ?? "sem marca"} · ${s.nome}`}
                        >
                          {x.inicio && <span className="mr-1 tabular-nums text-muted">{x.inicio}</span>}
                          <span className="text-text">{x.marca?.nome ?? x.titulo}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {lista.length > MAX_NO_DIA && (
                  <button type="button" onClick={() => setDiaAberto(expandido ? null : d)} className="mt-1 text-[11px] text-accent hover:underline">
                    {expandido ? "mostrar menos" : `+${lista.length - MAX_NO_DIA} mais`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Lista por dia (celular) */}
      <div className="mt-3 md:hidden">
        {diasComAcao.length === 0 ? (
          <Vazio>Nenhuma ação neste mês.</Vazio>
        ) : (
          <div className="space-y-4">
            {diasComAcao.map((d) => (
              <div key={d}>
                <div className={`mb-1.5 text-[12.5px] font-semibold capitalize ${d === hoje ? "text-accent" : "text-dim"}`}>
                  {nomeDiaDaSemana(d)}, {mostrarDia(d, true)}
                  {d === hoje && " · hoje"}
                </div>
                <ul className="space-y-1.5">
                  {(porDia.get(d) ?? []).map((x) => (
                    <li key={x.id}>
                      <Link href={`/ativacao/acoes/${x.id}`} className="card flex items-center gap-3 px-3 py-2.5">
                        <span className="w-11 shrink-0 text-[12px] tabular-nums text-muted">{x.inicio ?? "—"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium">{x.titulo}</span>
                          <span className="block truncate text-[11.5px] text-muted">{[x.marca?.nome, x.cidade].filter(Boolean).join(" · ")}</span>
                        </span>
                        <SeloSituacao acao={x} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
