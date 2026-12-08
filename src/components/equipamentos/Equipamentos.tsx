"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HandCoins, History, ImagePlus, LayoutGrid, Pencil, Plus, Search, Undo2 } from "lucide-react";
import {
  etiqueta,
  mostrarDia,
  normalizar,
  situacao,
  type EmprestimoTela,
  type EquipamentoTela,
} from "@/lib/equipamentos";
import { BlocoSituacao, COR, EscolherFoto, Foto, MarcaDevolvido, SeloSituacao, diasDeAtraso } from "./pecas";
import { ModalDevolver, ModalEmprestar, ModalEquipamento, ModalRegistro } from "./Modais";

/* ============================================================================
   Aba Equipamentos: inventário (cartões com foto e situação), o quadro
   "Emprestados agora" e o histórico de empréstimos (entregue em, equipamento,
   responsável, prazo e se devolveu).
   ========================================================================== */

type Aba = "inventario" | "historico";
type FiltroItens = "todos" | "disponiveis" | "emprestados" | "atrasados" | "semfoto";
type FiltroHist = "todos" | "abertos" | "devolvidos";

type Janela =
  | { tipo: "emprestar"; ids: string[] }
  | { tipo: "devolver"; emprestimoId: string }
  | { tipo: "item"; id: string | null }
  | { tipo: "registro"; emprestimoId: string };

export function Equipamentos({
  itens,
  emprestimos,
  pessoas,
  admin,
}: {
  itens: EquipamentoTela[];
  emprestimos: EmprestimoTela[];
  pessoas: string[];
  admin: boolean;
}) {
  const router = useRouter();
  const [aba, setAba] = useState<Aba>("inventario");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroItens>("todos");
  const [filtroHist, setFiltroHist] = useState<FiltroHist>("todos");
  const [janela, setJanela] = useState<Janela | null>(null);

  const porId = useMemo(() => new Map(itens.map((i) => [i.id, i])), [itens]);
  const abertos = useMemo(() => emprestimos.filter((e) => !e.devolvido), [emprestimos]);

  const contagem = useMemo(() => {
    const c = { todos: itens.length, disponiveis: 0, emprestados: 0, atrasados: 0, semfoto: 0 };
    for (const i of itens) {
      const s = situacao(i.aberto);
      if (s === "disponivel") c.disponiveis++;
      else c.emprestados++;
      if (s === "atrasado") c.atrasados++;
      if (!i.foto) c.semfoto++;
    }
    return c;
  }, [itens]);

  const q = normalizar(busca);

  const itensVisiveis = useMemo(
    () =>
      itens.filter((i) => {
        const s = situacao(i.aberto);
        if (filtro === "disponiveis" && s !== "disponivel") return false;
        if (filtro === "emprestados" && s === "disponivel") return false;
        if (filtro === "atrasados" && s !== "atrasado") return false;
        if (filtro === "semfoto" && i.foto) return false;
        if (!q) return true;
        return normalizar(`${etiqueta(i.numero)} ${i.numero} ${i.nome} ${i.especificacao} ${i.aberto?.pessoa ?? ""}`).includes(q);
      }),
    [itens, filtro, q],
  );

  const historico = useMemo(() => {
    const peso = (e: EmprestimoTela) => (e.devolvido ? 2 : situacao(e) === "atrasado" ? 0 : 1);
    return emprestimos
      .filter((e) => {
        if (filtroHist === "abertos" && e.devolvido) return false;
        if (filtroHist === "devolvidos" && !e.devolvido) return false;
        if (!q) return true;
        const i = porId.get(e.equipamentoId);
        return normalizar(
          `${e.pessoa} ${i ? `${etiqueta(i.numero)} ${i.numero} ${i.nome}` : ""} ${e.observacao} ${e.obsDevolucao}`,
        ).includes(q);
      })
      .sort((a, b) => peso(a) - peso(b) || b.retirada.localeCompare(a.retirada));
  }, [emprestimos, filtroHist, q, porId]);

  // Quadro "Emprestados agora": atrasados primeiro, depois a entrega mais antiga.
  const emprestadosVisiveis = useMemo(() => {
    if (filtro === "disponiveis" || filtro === "semfoto") return [];
    const ids = new Set(itensVisiveis.map((i) => i.id));
    return abertos
      .filter((e) => ids.has(e.equipamentoId))
      .filter((e) => filtro !== "atrasados" || situacao(e) === "atrasado")
      .sort(
        (a, b) =>
          Number(situacao(b) === "atrasado") - Number(situacao(a) === "atrasado") || a.retirada.localeCompare(b.retirada),
      );
  }, [abertos, itensVisiveis, filtro]);

  // Quem está com equipamento agora, para o atalho no histórico.
  const comQuem = useMemo(() => {
    const m = new Map<string, { nome: string; total: number; atrasado: boolean }>();
    for (const e of abertos) {
      const k = normalizar(e.pessoa);
      const atual = m.get(k) ?? { nome: e.pessoa, total: 0, atrasado: false };
      atual.total++;
      atual.atrasado ||= situacao(e) === "atrasado";
      m.set(k, atual);
    }
    return [...m.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
  }, [abertos]);

  const recarregar = () => router.refresh();
  const concluir = () => {
    setJanela(null);
    router.refresh();
  };

  const emprestimoDa = (id: string) => emprestimos.find((e) => e.id === id);

  return (
    <div className="flex h-full flex-col">
      {/* Cabeçalho */}
      <div className="border-b border-line px-4 pb-3 pt-4 sm:px-6 sm:pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full min-w-0 sm:w-auto sm:flex-1">
            <h1 className="text-[20px] font-semibold tracking-tight">Equipamentos</h1>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Inventário da NIX: o que foi entregue, o responsável por cada equipamento e se já devolveu.
            </p>
          </div>
          <button onClick={() => setJanela({ tipo: "item", id: null })} className="btn-ghost py-1.5 text-[12px]">
            <Plus className="h-3.5 w-3.5" /> Novo equipamento
          </button>
          <button onClick={() => setJanela({ tipo: "emprestar", ids: [] })} className="btn-primary py-1.5 text-[12.5px]">
            <HandCoins className="h-4 w-4" /> Emprestar
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-line p-0.5">
            <BotaoAba ativo={aba === "inventario"} onClick={() => setAba("inventario")}>
              <LayoutGrid className="h-3.5 w-3.5" /> Inventário
            </BotaoAba>
            <BotaoAba ativo={aba === "historico"} onClick={() => setAba("historico")}>
              <History className="h-3.5 w-3.5" /> Histórico
              <span className="text-faint">{emprestimos.length}</span>
            </BotaoAba>
          </div>

          <div className="relative w-full max-w-[260px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar nome ou pessoa"
              className="field !py-1.5 !pl-8 text-[12.5px]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {aba === "inventario" ? (
              <>
                <Chip ativo={filtro === "todos"} onClick={() => setFiltro("todos")} valor={contagem.todos}>
                  Todos
                </Chip>
                <Chip ativo={filtro === "disponiveis"} onClick={() => setFiltro("disponiveis")} valor={contagem.disponiveis} cor={COR.disponivel}>
                  Disponíveis
                </Chip>
                <Chip ativo={filtro === "emprestados"} onClick={() => setFiltro("emprestados")} valor={contagem.emprestados} cor={COR.emprestado}>
                  Emprestados
                </Chip>
                {contagem.atrasados > 0 && (
                  <Chip ativo={filtro === "atrasados"} onClick={() => setFiltro("atrasados")} valor={contagem.atrasados} cor={COR.atrasado}>
                    Atrasados
                  </Chip>
                )}
                {contagem.semfoto > 0 && (
                  <Chip ativo={filtro === "semfoto"} onClick={() => setFiltro("semfoto")} valor={contagem.semfoto}>
                    Sem foto
                  </Chip>
                )}
              </>
            ) : (
              <>
                <Chip ativo={filtroHist === "todos"} onClick={() => setFiltroHist("todos")} valor={emprestimos.length}>
                  Todos
                </Chip>
                <Chip ativo={filtroHist === "abertos"} onClick={() => setFiltroHist("abertos")} valor={abertos.length} cor={COR.emprestado}>
                  Não devolvidos
                </Chip>
                <Chip
                  ativo={filtroHist === "devolvidos"}
                  onClick={() => setFiltroHist("devolvidos")}
                  valor={emprestimos.length - abertos.length}
                  cor={COR.disponivel}
                >
                  Devolvidos
                </Chip>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Conteúdo */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        {aba === "inventario" ? (
          <>
            {emprestadosVisiveis.length > 0 && (
              <section className="mb-6">
                <Titulo>
                  Emprestados agora
                  <span className="ml-1.5 font-normal normal-case tracking-normal text-muted">
                    {emprestadosVisiveis.length} {emprestadosVisiveis.length === 1 ? "equipamento" : "equipamentos"} fora
                  </span>
                </Titulo>
                <TabelaEmprestimos
                  linhas={emprestadosVisiveis}
                  porId={porId}
                  onDevolver={(e) => setJanela({ tipo: "devolver", emprestimoId: e.id })}
                  onEditar={(e) => setJanela({ tipo: "registro", emprestimoId: e.id })}
                  onItem={(id) => setJanela({ tipo: "item", id })}
                />
              </section>
            )}
            {emprestadosVisiveis.length > 0 && <Titulo>Todos os equipamentos</Titulo>}
          {itensVisiveis.length === 0 ? (
            <Vazio>
              {itens.length === 0
                ? "Nenhum equipamento cadastrado. Use “Novo equipamento”."
                : "Nenhum equipamento com esse filtro."}
            </Vazio>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
              {itensVisiveis.map((i) => (
                <Cartao
                  key={i.id}
                  item={i}
                  onAbrir={() => setJanela({ tipo: "item", id: i.id })}
                  onEmprestar={() => setJanela({ tipo: "emprestar", ids: [i.id] })}
                  onDevolver={() => i.aberto && setJanela({ tipo: "devolver", emprestimoId: i.aberto.id })}
                  onFoto={recarregar}
                />
              ))}
            </div>
          )}
          </>
        ) : (
          <>
            {comQuem.length > 0 && filtroHist !== "devolvidos" && (
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">Responsáveis com equipamento</span>
                {comQuem.map((p) => (
                  <button
                    key={p.nome}
                    onClick={() => setBusca(p.nome)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-[12px] text-dim transition hover:border-faint hover:text-text"
                    title={`Ver o que ${p.nome} pegou`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: p.atrasado ? COR.atrasado : COR.emprestado }}
                    />
                    {p.nome}
                    <span className="text-faint">{p.total}</span>
                  </button>
                ))}
              </div>
            )}
            {historico.length === 0 ? (
              <Vazio>
                {emprestimos.length === 0
                  ? "Nenhum empréstimo registrado ainda. Use “Emprestar” quando alguém pegar um equipamento."
                  : "Nenhum registro com esse filtro."}
              </Vazio>
            ) : (
              <TabelaEmprestimos
                linhas={historico}
                porId={porId}
                onDevolver={(e) => setJanela({ tipo: "devolver", emprestimoId: e.id })}
                onEditar={(e) => setJanela({ tipo: "registro", emprestimoId: e.id })}
                onItem={(id) => setJanela({ tipo: "item", id })}
              />
            )}
          </>
        )}
      </div>

      {/* Janelas */}
      {janela?.tipo === "emprestar" && (
        <ModalEmprestar
          itens={itens}
          inicial={janela.ids}
          pessoas={pessoas}
          onClose={() => setJanela(null)}
          onFeito={concluir}
        />
      )}
      {janela?.tipo === "devolver" &&
        (() => {
          const e = emprestimoDa(janela.emprestimoId);
          return e && !e.devolvido ? (
            <ModalDevolver emprestimo={e} abertos={abertos} itens={itens} onClose={() => setJanela(null)} onFeito={concluir} />
          ) : null;
        })()}
      {janela?.tipo === "item" &&
        (() => {
          const item = janela.id ? porId.get(janela.id) : null;
          if (janela.id && !item) return null;
          return (
            <ModalEquipamento
              key={janela.id ?? "novo"}
              item={item ?? null}
              historico={item ? emprestimos.filter((e) => e.equipamentoId === item.id) : []}
              admin={admin}
              onClose={() => setJanela(null)}
              onFeito={concluir}
              onAtualizar={recarregar}
              onEmprestar={(id) => setJanela({ tipo: "emprestar", ids: [id] })}
              onDevolver={(e) => setJanela({ tipo: "devolver", emprestimoId: e.id })}
              onEditarRegistro={(e) => setJanela({ tipo: "registro", emprestimoId: e.id })}
            />
          );
        })()}
      {janela?.tipo === "registro" &&
        (() => {
          const e = emprestimoDa(janela.emprestimoId);
          return e ? (
            <ModalRegistro
              key={e.id}
              emprestimo={e}
              item={porId.get(e.equipamentoId)}
              pessoas={pessoas}
              onClose={() => setJanela(null)}
              onFeito={concluir}
            />
          ) : null;
        })()}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Cartao({
  item,
  onAbrir,
  onEmprestar,
  onDevolver,
  onFoto,
}: {
  item: EquipamentoTela;
  onAbrir: () => void;
  onEmprestar: () => void;
  onDevolver: () => void;
  onFoto: () => void;
}) {
  const s = situacao(item.aberto);
  const selos = (
    <>
      <span className="absolute left-2 top-2 rounded bg-ink/85 px-1.5 py-[1px] text-[10.5px] font-semibold tracking-wide text-dim">
        {etiqueta(item.numero)}
      </span>
      <span className="absolute right-2 top-2">
        <SeloSituacao aberto={item.aberto} naFoto />
      </span>
    </>
  );
  return (
    <div
      className="card flex flex-col overflow-hidden transition hover:border-faint"
      style={s !== "disponivel" ? { borderColor: `${COR[s]}66` } : undefined}
    >
      {item.foto ? (
        <button onClick={onAbrir} className="relative block" title="Abrir">
          <Foto src={item.foto} alt={item.nome} className="aspect-[4/3] w-full" />
          {selos}
        </button>
      ) : (
        <EscolherFoto equipamentoId={item.id} onEnviado={onFoto}>
          <span className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 border-b border-dashed border-line bg-surface text-faint transition hover:bg-surface2 hover:text-dim">
            <ImagePlus className="h-6 w-6" />
            <span className="text-[11.5px]">Adicionar foto</span>
          </span>
          {selos}
        </EscolherFoto>
      )}
      <div className="flex flex-1 flex-col p-3">
        <button onClick={onAbrir} className="text-left">
          <span className="block text-[13.5px] font-medium leading-snug">{item.nome}</span>
          {item.especificacao && (
            <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-muted">{item.especificacao}</span>
          )}
        </button>
        <div className="mt-auto pt-3">
          {item.aberto ? (
            <>
              <BlocoSituacao aberto={item.aberto} />
              <button
                onClick={onDevolver}
                className="btn-ghost mt-2 w-full !gap-1 !py-1 !text-[11.5px]"
                title="Marcar que o equipamento voltou"
              >
                <Undo2 className="h-3.5 w-3.5" /> Registrar devolução
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <BlocoSituacao aberto={null} />
              </div>
              <button onClick={onEmprestar} className="btn-ghost shrink-0 !gap-1 !px-2 !py-1 !text-[11.5px]" title="Registrar empréstimo">
                <HandCoins className="h-3.5 w-3.5" /> Emprestar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Tabela de controle: entregue em, equipamento, responsável, prazo e "Devolvido?". */
function TabelaEmprestimos({
  linhas,
  porId,
  onDevolver,
  onEditar,
  onItem,
}: {
  linhas: EmprestimoTela[];
  porId: Map<string, EquipamentoTela>;
  onDevolver: (e: EmprestimoTela) => void;
  onEditar: (e: EmprestimoTela) => void;
  onItem: (id: string) => void;
}) {
  const th = "px-3 py-2 text-left text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint";
  return (
    <div className="card relative overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-[12.5px]">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Entregue em</th>
            <th className={th}>Equipamento</th>
            <th className={th}>Responsável</th>
            <th className={th}>Devolve até</th>
            <th className={th}>Devolvido?</th>
            <th className={th}>Observação</th>
            <th className={th}>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((e) => {
            const i = porId.get(e.equipamentoId);
            const s = situacao(e);
            const atraso = diasDeAtraso(e);
            return (
              <tr
                key={e.id}
                className="border-b border-line last:border-b-0 hover:bg-surface/60"
                style={!e.devolvido ? { boxShadow: `inset 3px 0 0 ${COR[s]}` } : undefined}
              >
                <td className="whitespace-nowrap px-3 py-2 text-dim">{mostrarDia(e.retirada, true)}</td>
                <td className="px-3 py-2">
                  {i ? (
                    <button onClick={() => onItem(i.id)} className="flex items-center gap-2.5 text-left">
                      <Foto src={i.foto} alt="" className="h-8 w-8 shrink-0 rounded" />
                      <span className="whitespace-nowrap">
                        <span className="text-faint">{etiqueta(i.numero)}</span> {i.nome}
                      </span>
                    </button>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
                <td className="px-3 py-2 font-semibold text-text">{e.pessoa}</td>
                <td className="whitespace-nowrap px-3 py-2">
                  <span className={atraso ? "font-medium" : "text-dim"} style={atraso ? { color: COR.atrasado } : undefined}>
                    {mostrarDia(e.prevista, true)}
                  </span>
                  {atraso > 0 && (
                    <span className="ml-1 text-[11px]" style={{ color: COR.atrasado }}>
                      ({atraso === 1 ? "1 dia" : `${atraso} dias`} de atraso)
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <MarcaDevolvido e={e} />
                </td>
                <td className="max-w-[240px] px-3 py-2 text-muted">
                  <span className="line-clamp-2">
                    {e.observacao}
                    {e.obsDevolucao && (
                      <>
                        {e.observacao && " · "}
                        <span className="text-faint">volta: {e.obsDevolucao}</span>
                      </>
                    )}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  {!e.devolvido && (
                    <button onClick={() => onDevolver(e)} className="btn-ghost !gap-1 !px-2 !py-1 !text-[11.5px]">
                      <Undo2 className="h-3.5 w-3.5" /> Registrar devolução
                    </button>
                  )}
                  <button
                    onClick={() => onEditar(e)}
                    className="ml-1 rounded p-1.5 text-muted transition hover:bg-surface hover:text-text"
                    title="Corrigir registro"
                    aria-label="Corrigir registro"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">{children}</h2>;
}

function BotaoAba({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12.5px] transition ${
        ativo ? "bg-brand-soft font-medium text-text" : "text-muted hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function Chip({
  ativo,
  onClick,
  valor,
  cor,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  valor: number;
  cor?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition ${
        ativo ? "border-accent bg-brand-soft text-text" : "border-line text-dim hover:border-faint hover:text-text"
      }`}
    >
      {cor && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cor }} />}
      {children}
      <span className={ativo ? "text-dim" : "text-faint"}>{valor}</span>
    </button>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2 px-6 py-14 text-center text-[13px] text-muted">
      {children}
    </div>
  );
}
