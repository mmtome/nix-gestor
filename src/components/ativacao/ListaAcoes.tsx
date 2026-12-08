"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Plus, Search, Users } from "lucide-react";
import {
  COR_SITUACAO,
  NOME_SITUACAO,
  SITUACOES,
  financeiroDaAcao,
  horario,
  mostrarDia,
  nomeDiaDaSemana,
  normalizar,
  periodoPorExtenso,
  reais,
  situacaoExibida,
  type AcaoTela,
  type Periodo,
  type Situacao,
} from "@/lib/ativacao/regras";
import type { Cadastros } from "@/lib/ativacao/dados";
import { BarraPeriodo, SeloSituacao, Vazio } from "./pecas";
import { FormAcao } from "./FormAcao";

/* Lista das ações do período: busca, filtro por situação, evento e marca. */

export function ListaAcoes({
  acoes,
  periodo,
  cadastros,
  usuarioAtual,
  novaAberta,
  diaNova,
  eventoNova,
  filtroEvento = "",
  filtroProjeto = "",
}: {
  acoes: AcaoTela[];
  periodo: Periodo;
  cadastros: Cadastros;
  usuarioAtual: string;
  novaAberta?: boolean;
  diaNova?: string;
  eventoNova?: string;
  filtroEvento?: string;
  filtroProjeto?: string;
}) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<Situacao | "">("");
  const [evento, setEvento] = useState(filtroEvento);
  const [projeto, setProjeto] = useState(filtroProjeto);
  const projetoDoEvento = useMemo(() => new Map(cadastros.eventos.map((e) => [e.id, e.projectId])), [cadastros.eventos]);
  const projetosComEvento = cadastros.projetos.filter((p) => cadastros.eventos.some((e) => e.projectId === p.id));
  const [marca, setMarca] = useState("");
  const [nova, setNova] = useState(!!novaAberta);

  const q = normalizar(busca);
  const base = useMemo(
    () =>
      acoes.filter((a) => {
        if (evento && a.evento?.id !== evento) return false;
        if (projeto && (!a.evento || projetoDoEvento.get(a.evento.id) !== projeto)) return false;
        if (marca && a.marca?.id !== marca) return false;
        if (!q) return true;
        return normalizar(
          `${a.titulo} ${a.evento?.nome ?? ""} ${a.marca?.nome ?? ""} ${a.local} ${a.cidade} ${a.escalas.map((e) => e.promotora.nome).join(" ")}`,
        ).includes(q);
      }),
    [acoes, evento, projeto, projetoDoEvento, marca, q],
  );
  const contagem = useMemo(() => {
    const c = new Map<Situacao, number>();
    for (const a of base) c.set(a.situacao, (c.get(a.situacao) ?? 0) + 1);
    return c;
  }, [base]);
  const visiveis = situacao ? base.filter((a) => a.situacao === situacao) : base;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BarraPeriodo periodo={periodo} />
        <div className="flex gap-2">
          <a href={`/api/ativacao/exportar?de=${periodo.de}&ate=${periodo.ate}`} className="btn-ghost">
            <Download className="h-4 w-4" /> Planilha
          </a>
          <button type="button" onClick={() => setNova(true)} className="btn-primary">
            <Plus className="h-4 w-4" /> Nova ação
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <div className="relative col-span-2 min-w-0 sm:min-w-[12rem] sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar ação, local, cidade, pessoa…" className="field py-1.5 pl-8 text-[12.5px]" />
        </div>
        {projetosComEvento.length > 0 && (
          <select value={projeto} onChange={(e) => setProjeto(e.target.value)} className="field w-full min-w-0 py-1.5 text-[12.5px] sm:w-auto sm:max-w-[14rem]" aria-label="Projeto">
            <option value="">Todos os projetos</option>
            {projetosComEvento.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        )}
        <select value={evento} onChange={(e) => setEvento(e.target.value)} className="field w-full min-w-0 py-1.5 text-[12.5px] sm:w-auto sm:max-w-[14rem]" aria-label="Evento">
          <option value="">Todos os eventos</option>
          {cadastros.eventos.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nome}
            </option>
          ))}
        </select>
        <select value={marca} onChange={(e) => setMarca(e.target.value)} className="field w-full min-w-0 py-1.5 text-[12.5px] sm:w-auto sm:max-w-[14rem]" aria-label="Marca">
          <option value="">Todas as marcas</option>
          {cadastros.marcas.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Chip ativo={!situacao} onClick={() => setSituacao("")} rotulo="Todas" n={base.length} />
        {SITUACOES.filter((s) => contagem.get(s)).map((s) => (
          <Chip key={s} ativo={situacao === s} onClick={() => setSituacao(situacao === s ? "" : s)} rotulo={NOME_SITUACAO[s]} n={contagem.get(s) ?? 0} cor={COR_SITUACAO[s]} />
        ))}
      </div>

      <p className="mt-4 text-[12px] text-muted">
        {visiveis.length} ação(ões) em {periodoPorExtenso(periodo)}
      </p>

      {visiveis.length === 0 ? (
        <div className="mt-3">
          <Vazio>
            Nenhuma ação neste recorte. {acoes.length === 0 && "Crie a primeira em “Nova ação” (cadastre antes eventos, marcas e equipe em Cadastros)."}
          </Vazio>
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-graphite">
          {visiveis.map((a) => {
            const f = financeiroDaAcao(a);
            const s = situacaoExibida(a);
            return (
              <li key={a.id}>
                <Link
                  href={`/ativacao/acoes/${a.id}`}
                  className="grid grid-cols-[4.2rem_1fr] gap-x-3 gap-y-1 px-3 py-3 transition hover:bg-surface sm:grid-cols-[4.6rem_1fr_9rem_8rem_9.5rem] sm:items-center sm:px-4"
                  style={{ boxShadow: `inset 3px 0 0 ${s.cor}` }}
                >
                  <div className="row-span-2 sm:row-span-1">
                    <div className="text-[13px] font-semibold tabular-nums">{mostrarDia(a.dia, true)}</div>
                    <div className="text-[11px] capitalize text-muted">{nomeDiaDaSemana(a.dia).slice(0, 3)}</div>
                    {a.inicio && <div className="text-[11px] tabular-nums text-faint">{a.inicio}</div>}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-medium">
                      {a.titulo}
                      {a.exemplo && <span className="ml-2 rounded bg-surface2 px-1.5 py-0.5 text-[10px] font-normal text-muted">exemplo</span>}
                    </div>
                    <div className="truncate text-[12px] text-muted">
                      {[a.evento?.nome, a.marca?.nome, [a.cidade, a.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] text-dim sm:justify-start">
                    <Users className="h-3.5 w-3.5 text-faint" />
                    {a.escalas.length ? `${a.escalas.length} na equipe` : <span className="text-faint">sem equipe</span>}
                    <span className="text-faint sm:hidden">· {horario(a.inicio, a.fim)}</span>
                  </div>
                  <div className="text-[12px] tabular-nums text-dim sm:text-right">
                    {a.investimento !== null ? reais(a.investimento, true) : <span className="text-faint">sem previsto</span>}
                    {f.gasto > 0 && <div className="text-[11px] text-faint">gasto {reais(f.gasto, true)}</div>}
                  </div>
                  <div className="col-start-2 sm:col-start-auto sm:text-right">
                    <SeloSituacao acao={a} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {nova && (
        <FormAcao
          aberto
          aoFechar={() => setNova(false)}
          aoSalvar={(id) => {
            setNova(false);
            router.push(`/ativacao/acoes/${id}`);
          }}
          cadastros={cadastros}
          diaInicial={diaNova}
          eventoInicial={eventoNova}
          usuarioAtual={usuarioAtual}
        />
      )}
    </div>
  );
}

function Chip({ ativo, onClick, rotulo, n, cor }: { ativo: boolean; onClick: () => void; rotulo: string; n: number; cor?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition ${
        ativo ? "border-accent bg-brand-soft text-text" : "border-line text-dim hover:border-faint hover:text-text"
      }`}
    >
      {cor && <span className="h-2 w-2 rounded-full" style={{ background: cor }} />}
      {rotulo}
      <span className="tabular-nums text-muted">{n}</span>
    </button>
  );
}
