"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, Lock, Pencil, Plus, Sparkles, Tag, Trash2, Wallet } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { apagarExemplo, excluirCadastro, salvarEvento, salvarMarca, salvarPromotora } from "@/actions/ativacao";
import { NOME_TIPO_PIX, TIPOS_PIX, mostrarDia, reais, resumoPagamento, type Pagamento, type TipoPix } from "@/lib/ativacao/regras";
import type { Cadastros } from "@/lib/ativacao/dados";
import { Campo, ConfirmarDuasVezes, Erro, Secao, Vazio } from "./pecas";

/* Cadastros da Ativação: eventos, marcas, equipe de campo e os dados de exemplo. */

type Evento = Cadastros["eventos"][number];
type Marca = Cadastros["marcas"][number];
type Promotora = Cadastros["promotoras"][number];
type Janela = { tipo: "evento"; item: Evento | null } | { tipo: "marca"; item: Marca | null } | { tipo: "promotora"; item: Promotora | null };

const centavos = (c: number | null) => (c === null ? "" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }));

export function CadastrosAtivacao({ c, admin, exemplos, pagamentos }: { c: Cadastros; admin: boolean; exemplos: number; pagamentos: Record<string, Pagamento> }) {
  const router = useRouter();
  const [janela, setJanela] = useState<Janela | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const fechar = () => setJanela(null);
  const salvo = () => {
    setJanela(null);
    router.refresh();
  };
  const rodar = (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) => {
    setErro(null);
    iniciar(async () => {
      const r = await fn();
      if (r.ok) router.refresh();
      else setErro(r.erro);
    });
  };

  return (
    <div className="mx-auto max-w-6xl">
      {erro && (
        <div className="mb-4">
          <Erro>{erro}</Erro>
        </div>
      )}

      <Secao
        titulo="Eventos e campanhas"
        subtitulo="Um evento reúne as ações (rodeio, calourada, festival) e pertence a um projeto do gestor: as ações dele aparecem na aba Ativação do projeto."
        acao={
          <button type="button" className="btn-ghost" onClick={() => setJanela({ tipo: "evento", item: null })}>
            <Plus className="h-4 w-4" /> Novo evento
          </button>
        }
      >
        {c.eventos.some((e) => !e.projectId) && (
          <p className="mb-3 rounded-[10px] border border-[#E8B04A]/40 bg-[#E8B04A]/10 px-3 py-2 text-[12.5px] text-[#E8B04A]">
            {c.eventos.filter((e) => !e.projectId).length} evento(s) sem projeto. Clique no lápis e escolha o projeto do gestor: assim as ações aparecem no projeto certo.
          </p>
        )}
        {c.eventos.length === 0 ? (
          <Vazio>Nenhum evento cadastrado.</Vazio>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {c.eventos.map((e) => (
              <div key={e.id} className="card flex items-start gap-3 p-3.5">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold">{e.nome}</div>
                  <div className="text-[12px] text-muted">
                    {[e.inicio && `${mostrarDia(e.inicio, true)}${e.fim && e.fim !== e.inicio ? ` a ${mostrarDia(e.fim, true)}` : ""}`, e.cidade && `${e.cidade}${e.uf ? `/${e.uf}` : ""}`]
                      .filter(Boolean)
                      .join(" · ") || "sem data"}
                  </div>
                  <div className="mt-1 text-[12px] text-dim">
                    {e.acoes} ação(ões){e.orcamento !== null && ` · orçamento ${reais(e.orcamento, true)}`}
                    {" · "}
                    {e.projectId ? (
                      <Link href={`/projects/${e.projectId}/ativacao`} className="text-accent hover:underline">
                        {c.projetos.find((p) => p.id === e.projectId)?.nome ?? "projeto"}
                      </Link>
                    ) : (
                      <span className="text-[#E8B04A]">sem projeto</span>
                    )}
                  </div>
                  <Link href={`/ativacao/acoes?nova=1&evento=${e.id}`} className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
                    <Plus className="h-3 w-3" /> ação neste evento
                  </Link>
                </div>
                <button type="button" className="rounded p-1 text-muted hover:bg-surface hover:text-text" onClick={() => setJanela({ tipo: "evento", item: e })} title="Editar">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Secao>

      <Secao
        titulo="Marcas e patrocinadores"
        acao={
          <button type="button" className="btn-ghost" onClick={() => setJanela({ tipo: "marca", item: null })}>
            <Plus className="h-4 w-4" /> Nova marca
          </button>
        }
      >
        {c.marcas.length === 0 ? (
          <Vazio>Nenhuma marca cadastrada.</Vazio>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {c.marcas.map((m) => (
              <div key={m.id} className={`card flex items-start gap-3 p-3.5 ${m.ativa ? "" : "opacity-60"}`}>
                <Tag className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold">
                    {m.nome}
                    {!m.ativa && <span className="ml-2 text-[11px] font-normal text-muted">inativa</span>}
                  </div>
                  <div className="truncate text-[12px] text-muted">{m.contato || "sem contato"}</div>
                  <div className="mt-1 text-[12px] text-dim">{m.acoes} ação(ões)</div>
                </div>
                <button type="button" className="rounded p-1 text-muted hover:bg-surface hover:text-text" onClick={() => setJanela({ tipo: "marca", item: m })} title="Editar">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Secao>

      <Secao
        titulo="Equipe de campo"
        subtitulo={`Promotoras, degustadoras e recepcionistas. O cachê habitual entra sozinho ao escalar (dá para mudar na ação).${
          admin ? " Os dados de pagamento (Pix, CPF, banco) só aparecem para administradores." : ""
        }`}
        acao={
          <button type="button" className="btn-ghost" onClick={() => setJanela({ tipo: "promotora", item: null })}>
            <Plus className="h-4 w-4" /> Nova pessoa
          </button>
        }
      >
        {c.promotoras.length === 0 ? (
          <Vazio>Ninguém cadastrado na equipe de campo.</Vazio>
        ) : (
          <div className="overflow-x-auto rounded-[10px] border border-line">
            <table className={`w-full text-[12.5px] ${admin ? "min-w-[820px]" : "min-w-[640px]"}`}>
              <thead className="bg-surface text-left text-[11.5px] text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Nome</th>
                  <th className="px-3 py-2 font-medium">WhatsApp</th>
                  <th className="px-3 py-2 font-medium">Cidade</th>
                  <th className="px-3 py-2 text-right font-medium">Cachê habitual</th>
                  {admin && <th className="px-3 py-2 font-medium">Pagamento</th>}
                  <th className="px-3 py-2 text-right font-medium">Ações</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {c.promotoras.map((p) => (
                  <tr key={p.id} className={p.ativa ? "" : "opacity-60"}>
                    <td className="px-3 py-2 font-medium">
                      {p.nome}
                      {!p.ativa && <span className="ml-2 text-[11px] font-normal text-muted">inativa</span>}
                      {p.observacao && <div className="text-[11.5px] font-normal text-muted">{p.observacao}</div>}
                    </td>
                    <td className="px-3 py-2 text-dim">{p.whatsapp || "—"}</td>
                    <td className="px-3 py-2 text-dim">{p.cidade || "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{reais(p.cache)}</td>
                    {admin && (
                      <td className="max-w-[15rem] px-3 py-2">
                        {resumoPagamento(pagamentos[p.id]) ? (
                          <span className="block truncate text-dim" title={resumoPagamento(pagamentos[p.id]) ?? undefined}>
                            {resumoPagamento(pagamentos[p.id])}
                          </span>
                        ) : (
                          <button type="button" className="text-[#E8B04A] hover:underline" onClick={() => setJanela({ tipo: "promotora", item: p })}>
                            falta o Pix
                          </button>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2 text-right tabular-nums">{p.escalas}</td>
                    <td className="px-2 text-right">
                      <button type="button" className="rounded p-1 text-muted hover:bg-surface hover:text-text" onClick={() => setJanela({ tipo: "promotora", item: p })} title="Editar">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Secao>

      {/* A aba começa limpa: só aparece se ainda houver dado de exemplo, para apagar. */}
      {admin && exemplos > 0 && (
        <Secao titulo="Dados de exemplo" subtitulo="Ações, marcas, eventos e equipe fictícios (marcados como “exemplo”).">
          <div className="card flex flex-wrap items-center gap-3 p-4">
            <Sparkles className="h-5 w-5 text-warn" />
            <p className="min-w-[14rem] flex-1 text-[12.5px] text-dim">
              {`Há ${exemplos} ação(ões) de exemplo. Apague todas de uma vez: os cadastros reais não são afetados.`}
            </p>
            <ConfirmarDuasVezes rotulo={<><Trash2 className="h-4 w-4" /> Apagar dados de exemplo</>} confirmar="Apagar tudo que é exemplo?" disabled={pendente} onConfirmar={() => rodar(apagarExemplo)} />
          </div>
        </Secao>
      )}

      {janela?.tipo === "evento" && <FormEvento item={janela.item} projetos={c.projetos} admin={admin} aoFechar={fechar} aoSalvar={salvo} />}
      {janela?.tipo === "marca" && <FormMarca item={janela.item} admin={admin} aoFechar={fechar} aoSalvar={salvo} />}
      {janela?.tipo === "promotora" && (
        <FormPromotora item={janela.item} admin={admin} pagamento={janela.item ? pagamentos[janela.item.id] : undefined} aoFechar={fechar} aoSalvar={salvo} />
      )}
    </div>
  );
}

function Rodape({
  pendente,
  aoFechar,
  excluir,
}: {
  pendente: boolean;
  aoFechar: () => void;
  excluir?: { rotulo: string; fazer: () => void };
}) {
  return (
    <div className="mt-4 flex items-center justify-between gap-2">
      <div>{excluir && <ConfirmarDuasVezes rotulo={<><Trash2 className="h-4 w-4" /> Excluir</>} confirmar={excluir.rotulo} onConfirmar={excluir.fazer} />}</div>
      <div className="flex gap-2">
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Cancelar
        </button>
        <button type="submit" disabled={pendente} className="btn-primary">
          {pendente && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
        </button>
      </div>
    </div>
  );
}

function useEnvio(aoSalvar: () => void) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const enviar = (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) => {
    setErro(null);
    iniciar(async () => {
      const r = await fn();
      if (r.ok) aoSalvar();
      else setErro(r.erro);
    });
  };
  return { erro, pendente, enviar };
}

function FormEvento({ item, projetos, admin, aoFechar, aoSalvar }: { item: Evento | null; projetos: Cadastros["projetos"]; admin: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState({
    nome: item?.nome ?? "",
    cidade: item?.cidade ?? "",
    uf: item?.uf ?? "MG",
    inicio: item?.inicio ?? "",
    fim: item?.fim ?? "",
    orcamento: centavos(item?.orcamento ?? null),
    projectId: item?.projectId ?? "",
  });
  const { erro, pendente, enviar } = useEnvio(aoSalvar);
  const muda = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  return (
    <Modal open onClose={aoFechar} title={item ? "Editar evento" : "Novo evento"}>
      <form
        className="grid grid-cols-6 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          enviar(() => salvarEvento({ ...f, id: item?.id }));
        }}
      >
        <Campo rotulo="Nome *" className="col-span-6">
          <input className="field" value={f.nome} onChange={muda("nome")} autoFocus maxLength={120} placeholder="Ex.: Uberaba Rodeo Show 2027" />
        </Campo>
        <Campo rotulo="Cidade" className="col-span-4">
          <input className="field" value={f.cidade} onChange={muda("cidade")} />
        </Campo>
        <Campo rotulo="UF" className="col-span-2">
          <input className="field uppercase" value={f.uf} onChange={muda("uf")} maxLength={2} />
        </Campo>
        <Campo rotulo="Início" className="col-span-6 sm:col-span-3">
          <input type="date" className="field" value={f.inicio} onChange={muda("inicio")} />
        </Campo>
        <Campo rotulo="Fim" className="col-span-6 sm:col-span-3">
          <input type="date" className="field" value={f.fim} onChange={muda("fim")} />
        </Campo>
        <Campo rotulo="Orçamento (R$)" className="col-span-6 sm:col-span-3">
          <input className="field" inputMode="decimal" value={f.orcamento} onChange={muda("orcamento")} placeholder="60.000,00" />
        </Campo>
        <Campo rotulo="Projeto do gestor *" className="col-span-6 sm:col-span-3" dica={projetos.length ? undefined : "Crie o projeto em Projetos antes."}>
          <select className="field" value={f.projectId} onChange={muda("projectId")} required>
            <option value="" disabled>
              Escolha o projeto…
            </option>
            {projetos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </Campo>
        <div className="col-span-6">
          <Erro>{erro}</Erro>
          <Rodape
            pendente={pendente}
            aoFechar={aoFechar}
            excluir={item && admin ? { rotulo: item.acoes ? `Excluir? ${item.acoes} ação(ões) ficam sem evento` : "Excluir mesmo?", fazer: () => enviar(() => excluirCadastro({ tipo: "evento", id: item.id })) } : undefined}
          />
        </div>
      </form>
    </Modal>
  );
}

function FormMarca({ item, admin, aoFechar, aoSalvar }: { item: Marca | null; admin: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState({ nome: item?.nome ?? "", contato: item?.contato ?? "", ativa: item?.ativa ?? true });
  const { erro, pendente, enviar } = useEnvio(aoSalvar);
  return (
    <Modal open onClose={aoFechar} title={item ? "Editar marca" : "Nova marca"}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          enviar(() => salvarMarca({ ...f, id: item?.id }));
        }}
      >
        <Campo rotulo="Nome *">
          <input className="field" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoFocus maxLength={100} />
        </Campo>
        <Campo rotulo="Contato na marca" dica="Quem recebe o relatório (nome, e-mail ou telefone).">
          <input className="field" value={f.contato} onChange={(e) => setF({ ...f, contato: e.target.value })} maxLength={200} />
        </Campo>
        <label className="flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" className="h-4 w-4 accent-[#8013a8]" checked={f.ativa} onChange={(e) => setF({ ...f, ativa: e.target.checked })} /> Ativa (aparece ao criar ações)
        </label>
        <Erro>{erro}</Erro>
        <Rodape
          pendente={pendente}
          aoFechar={aoFechar}
          excluir={item && admin ? { rotulo: item.acoes ? `Excluir? ${item.acoes} ação(ões) ficam sem marca` : "Excluir mesmo?", fazer: () => enviar(() => excluirCadastro({ tipo: "marca", id: item.id })) } : undefined}
        />
      </form>
    </Modal>
  );
}

const EXEMPLO_PIX: Record<TipoPix | "", { dica: string; teclado: "text" | "numeric" | "tel" | "email" }> = {
  "": { dica: "Escolha o tipo antes", teclado: "text" },
  cpf: { dica: "000.000.000-00", teclado: "numeric" },
  cnpj: { dica: "00.000.000/0000-00", teclado: "text" },
  celular: { dica: "(34) 99999-9999", teclado: "tel" },
  email: { dica: "nome@email.com", teclado: "email" },
  aleatoria: { dica: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", teclado: "text" },
};

function FormPromotora({
  item,
  admin,
  pagamento,
  aoFechar,
  aoSalvar,
}: {
  item: Promotora | null;
  admin: boolean;
  pagamento: Pagamento | undefined;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [f, setF] = useState({
    nome: item?.nome ?? "",
    whatsapp: item?.whatsapp ?? "",
    cidade: item?.cidade ?? "",
    cache: centavos(item?.cache ?? null),
    observacao: item?.observacao ?? "",
    ativa: item?.ativa ?? true,
  });
  const [pg, setPg] = useState({
    pixTipo: (pagamento?.pixTipo ?? "") as TipoPix | "",
    pixChave: pagamento?.pixChave ?? "",
    titular: pagamento?.titular ?? "",
    documento: pagamento?.documento ?? "",
    banco: pagamento?.banco ?? "",
    agencia: pagamento?.agencia ?? "",
    conta: pagamento?.conta ?? "",
  });
  const { erro, pendente, enviar } = useEnvio(aoSalvar);
  const muda = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  const mudaPg = (k: keyof typeof pg) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setPg((v) => ({ ...v, [k]: e.target.value }));
  const exemploPix = EXEMPLO_PIX[pg.pixTipo];
  return (
    <Modal open onClose={aoFechar} title={item ? "Editar pessoa da equipe" : "Nova pessoa da equipe"}>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          // Chave Pix por CPF/CNPJ já é o documento de quem recebe: preenche se ficou vazio.
          const documento = pg.documento || (pg.pixTipo === "cpf" || pg.pixTipo === "cnpj" ? pg.pixChave : "");
          enviar(() => salvarPromotora({ ...f, id: item?.id, pagamento: admin ? { ...pg, documento } : undefined }));
        }}
      >
        <Campo rotulo="Nome *" className="col-span-2">
          <input className="field" value={f.nome} onChange={muda("nome")} autoFocus maxLength={100} />
        </Campo>
        <Campo rotulo="WhatsApp" dica="Com DDD. O link do app vai por aqui.">
          <input className="field" inputMode="tel" value={f.whatsapp} onChange={muda("whatsapp")} placeholder="(34) 99999-9999" maxLength={40} />
        </Campo>
        <Campo rotulo="Cidade">
          <input className="field" value={f.cidade} onChange={muda("cidade")} maxLength={80} />
        </Campo>
        <Campo rotulo="Cachê habitual por ação (R$)" className="col-span-2">
          <input className="field" inputMode="decimal" value={f.cache} onChange={muda("cache")} placeholder="150,00" />
        </Campo>
        <Campo rotulo="Observação" className="col-span-2">
          <input className="field" value={f.observacao} onChange={muda("observacao")} maxLength={500} placeholder="Disponibilidade, experiência, tamanho do uniforme…" />
        </Campo>
        <label className="col-span-2 flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" className="h-4 w-4 accent-[#8013a8]" checked={f.ativa} onChange={(e) => setF({ ...f, ativa: e.target.checked })} /> Ativa (aparece para escalar)
        </label>
        {admin && (
          <>
            <div className="col-span-2 mt-1 border-t border-line pt-3">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                <Wallet className="h-4 w-4 text-accent" /> Dados de pagamento
              </div>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-faint">
                <Lock className="h-3 w-3 shrink-0" /> Só administradores veem. Aparecem no Financeiro, na hora de pagar o cachê.
              </p>
            </div>
            <Campo rotulo="Tipo da chave Pix">
              <select
                className="field"
                value={pg.pixTipo}
                onChange={(e) => {
                  const pixTipo = e.target.value as TipoPix | "";
                  setPg((v) => ({ ...v, pixTipo, pixChave: pixTipo ? v.pixChave : "" }));
                }}
              >
                <option value="">Sem Pix</option>
                {TIPOS_PIX.map((t) => (
                  <option key={t} value={t}>
                    {NOME_TIPO_PIX[t]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Chave Pix">
              <input
                className="field"
                value={pg.pixChave}
                onChange={mudaPg("pixChave")}
                disabled={!pg.pixTipo}
                inputMode={exemploPix.teclado}
                placeholder={exemploPix.dica}
                maxLength={140}
                autoComplete="off"
              />
            </Campo>
            <Campo rotulo="Titular da conta" dica="Só se a conta não for dela.">
              <input className="field" value={pg.titular} onChange={mudaPg("titular")} maxLength={100} autoComplete="off" />
            </Campo>
            <Campo rotulo="CPF ou CNPJ" dica="De quem recebe (recibo ou nota).">
              <input className="field" value={pg.documento} onChange={mudaPg("documento")} maxLength={20} placeholder="000.000.000-00" autoComplete="off" />
            </Campo>
            <Campo rotulo="Banco" className="col-span-2" dica="Só se ela não tiver Pix.">
              <input className="field" value={pg.banco} onChange={mudaPg("banco")} maxLength={80} placeholder="Ex.: Nubank, Caixa, Banco do Brasil" autoComplete="off" />
            </Campo>
            <Campo rotulo="Agência">
              <input className="field" inputMode="numeric" value={pg.agencia} onChange={mudaPg("agencia")} maxLength={20} autoComplete="off" />
            </Campo>
            <Campo rotulo="Conta">
              <input className="field" value={pg.conta} onChange={mudaPg("conta")} maxLength={30} placeholder="00000-0 (corrente)" autoComplete="off" />
            </Campo>
            {pagamento?.atualizadoEm && (
              <p className="col-span-2 -mt-1 text-[11px] text-faint">
                Última mudança em {new Date(pagamento.atualizadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                {pagamento.atualizadoPor ? ` por ${pagamento.atualizadoPor}` : ""}.
              </p>
            )}
          </>
        )}
        <div className="col-span-2">
          <Erro>{erro}</Erro>
          <Rodape
            pendente={pendente}
            aoFechar={aoFechar}
            excluir={
              item && admin
                ? item.escalas
                  ? undefined
                  : { rotulo: "Excluir mesmo?", fazer: () => enviar(() => excluirCadastro({ tipo: "promotora", id: item.id })) }
                : undefined
            }
          />
          {item && admin && item.escalas > 0 && <p className="mt-2 text-[11px] text-faint">Está em {item.escalas} escala(s): desative em vez de excluir, para manter o histórico.</p>}
        </div>
      </form>
    </Modal>
  );
}

