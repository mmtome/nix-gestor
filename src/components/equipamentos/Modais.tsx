"use client";

import { useMemo, useState, useTransition } from "react";
import { Camera, HandCoins, Pencil, Search, Trash2, Undo2, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  devolver,
  editarEmprestimo,
  emprestar,
  excluirEmprestimo,
  excluirEquipamento,
  salvarEquipamento,
} from "@/actions/equipamentos";
import {
  etiqueta,
  hoje,
  mostrarDia,
  normalizar,
  type EmprestimoTela,
  type EquipamentoTela,
} from "@/lib/equipamentos";
import { BlocoSituacao, ConfirmarDuasVezes, Erro, Foto, MarcaDevolvido, enviarFoto } from "./pecas";

/* ============================================================================
   Janelas da aba Equipamentos. Cada uma termina chamando onFeito, que
   recarrega os dados da página e fecha.
   ========================================================================== */

const rotulo = "mb-1 block text-[11.5px] font-medium text-dim";

/* -------------------------------------------------------------------------- */
/* Emprestar                                                                   */
/* -------------------------------------------------------------------------- */

export function ModalEmprestar({
  itens,
  inicial,
  pessoas,
  onClose,
  onFeito,
}: {
  itens: EquipamentoTela[];
  inicial: string[];
  pessoas: string[];
  onClose: () => void;
  onFeito: () => void;
}) {
  const livres = itens.filter((i) => !i.aberto);
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(inicial.filter((id) => livres.some((l) => l.id === id))));
  const [busca, setBusca] = useState("");
  const [pessoa, setPessoa] = useState("");
  const [retirada, setRetirada] = useState(hoje());
  const [prevista, setPrevista] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, start] = useTransition();

  const visiveis = useMemo(() => {
    const q = normalizar(busca);
    if (!q) return livres;
    return livres.filter((i) => normalizar(`${etiqueta(i.numero)} ${i.numero} ${i.nome} ${i.especificacao}`).includes(q));
  }, [busca, livres]);

  function alternar(id: string) {
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    start(async () => {
      const r = await emprestar({
        equipamentoIds: [...marcados],
        pessoa,
        retirada,
        prevista: prevista || null,
        observacao,
      });
      if (r.ok) onFeito();
      else setErro(r.erro);
    });
  }

  const escolhidos = livres.filter((i) => marcados.has(i.id));

  return (
    <Modal open onClose={onClose} title="Emprestar equipamento" width="max-w-xl">
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className={rotulo + " !mb-0"}>Equipamentos ({marcados.size} escolhido{marcados.size === 1 ? "" : "s"})</span>
            <span className="text-[11px] text-faint">{livres.length} disponíveis</span>
          </div>
          {escolhidos.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {escolhidos.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => alternar(i.id)}
                  className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11.5px] text-text hover:bg-surface2"
                  title="Tirar da lista"
                >
                  {etiqueta(i.numero)} {i.nome} <X className="h-3 w-3 text-muted" />
                </button>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Procurar por nome ou número"
              className="field !py-1.5 !pl-8 text-[13px]"
            />
          </div>
          <div className="mt-1.5 max-h-60 overflow-y-auto rounded-md border border-line">
            {visiveis.length === 0 && (
              <p className="px-3 py-3 text-[12px] text-faint">
                {livres.length === 0 ? "Todos os equipamentos estão emprestados." : "Nenhum disponível com esse nome."}
              </p>
            )}
            {visiveis.map((i) => (
              <label
                key={i.id}
                className="flex cursor-pointer items-center gap-2.5 border-b border-line px-2.5 py-1.5 last:border-b-0 hover:bg-surface"
              >
                <input
                  type="checkbox"
                  checked={marcados.has(i.id)}
                  onChange={() => alternar(i.id)}
                  className="h-3.5 w-3.5 accent-[#8013a8]"
                />
                <Foto src={i.foto} alt="" className="h-8 w-8 shrink-0 rounded" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px]">
                    <span className="text-faint">{etiqueta(i.numero)}</span> {i.nome}
                  </span>
                  {i.especificacao && <span className="block truncate text-[11px] text-muted">{i.especificacao}</span>}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className={rotulo} htmlFor="emp-pessoa">
            Responsável (quem pegou)
          </label>
          <input
            id="emp-pessoa"
            list="equip-pessoas"
            value={pessoa}
            onChange={(e) => setPessoa(e.target.value)}
            placeholder="Nome da pessoa"
            className="field"
            autoComplete="off"
            required
          />
          <datalist id="equip-pessoas">
            {pessoas.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={rotulo} htmlFor="emp-retirada">
              Entregue em
            </label>
            <input
              id="emp-retirada"
              type="date"
              value={retirada}
              max={hoje()}
              onChange={(e) => setRetirada(e.target.value)}
              className="field"
              required
            />
          </div>
          <div>
            <label className={rotulo} htmlFor="emp-prevista">
              Devolve até <span className="font-normal text-faint">(opcional)</span>
            </label>
            <input
              id="emp-prevista"
              type="date"
              value={prevista}
              min={retirada}
              onChange={(e) => setPrevista(e.target.value)}
              className="field"
            />
          </div>
        </div>

        <div>
          <label className={rotulo} htmlFor="emp-obs">
            Observação <span className="font-normal text-faint">(opcional)</span>
          </label>
          <input
            id="emp-obs"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Ex.: gravação do Festival, leva na mochila"
            className="field"
            maxLength={500}
          />
        </div>

        <Erro>{erro}</Erro>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={pendente || marcados.size === 0 || !pessoa.trim()}>
            <HandCoins className="h-4 w-4" />
            {pendente ? "Registrando…" : marcados.size > 1 ? `Emprestar ${marcados.size} itens` : "Emprestar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Devolver                                                                    */
/* -------------------------------------------------------------------------- */

export function ModalDevolver({
  emprestimo,
  abertos,
  itens,
  onClose,
  onFeito,
}: {
  emprestimo: EmprestimoTela;
  /** Todos os empréstimos em aberto, para oferecer os outros itens da mesma pessoa. */
  abertos: EmprestimoTela[];
  itens: EquipamentoTela[];
  onClose: () => void;
  onFeito: () => void;
}) {
  const porId = useMemo(() => new Map(itens.map((i) => [i.id, i])), [itens]);
  // Os outros itens que a mesma pessoa ainda tem; os pegos no mesmo dia já vêm marcados.
  const daPessoa = abertos.filter((e) => normalizar(e.pessoa) === normalizar(emprestimo.pessoa));
  const [marcados, setMarcados] = useState<Set<string>>(
    () => new Set(daPessoa.filter((e) => e.id === emprestimo.id || e.retirada === emprestimo.retirada).map((e) => e.id)),
  );
  const [data, setData] = useState(hoje());
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, start] = useTransition();

  function alternar(id: string) {
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    start(async () => {
      const r = await devolver({ emprestimoIds: [...marcados], devolvido: data, obsDevolucao: obs });
      if (r.ok) onFeito();
      else setErro(r.erro);
    });
  }

  return (
    <Modal open onClose={onClose} title={`Registrar devolução · ${emprestimo.pessoa}`} width="max-w-lg">
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <span className={rotulo}>
            {daPessoa.length > 1 ? `O que voltou (${emprestimo.pessoa} é responsável por ${daPessoa.length} itens)` : "O que voltou"}
          </span>
          <div className="rounded-md border border-line">
            {daPessoa.map((e) => {
              const i = porId.get(e.equipamentoId);
              return (
                <label
                  key={e.id}
                  className="flex cursor-pointer items-center gap-2.5 border-b border-line px-2.5 py-1.5 last:border-b-0 hover:bg-surface"
                >
                  <input
                    type="checkbox"
                    checked={marcados.has(e.id)}
                    onChange={() => alternar(e.id)}
                    className="h-3.5 w-3.5 accent-[#8013a8]"
                  />
                  <Foto src={i?.foto ?? null} alt="" className="h-8 w-8 shrink-0 rounded" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px]">
                      {i && <span className="text-faint">{etiqueta(i.numero)}</span>} {i?.nome ?? "Equipamento"}
                    </span>
                    <span className="block truncate text-[11px] text-muted">entregue em {mostrarDia(e.retirada, true)}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={rotulo} htmlFor="dev-data">
              Data da devolução
            </label>
            <input
              id="dev-data"
              type="date"
              value={data}
              max={hoje()}
              onChange={(e) => setData(e.target.value)}
              className="field"
              required
            />
          </div>
          <div>
            <label className={rotulo} htmlFor="dev-obs">
              Como voltou? <span className="font-normal text-faint">(opcional)</span>
            </label>
            <input
              id="dev-obs"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Ex.: tudo certo"
              className="field"
              maxLength={500}
            />
          </div>
        </div>

        <Erro>{erro}</Erro>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={pendente || marcados.size === 0}>
            <Undo2 className="h-4 w-4" />
            {pendente ? "Registrando…" : marcados.size > 1 ? `Devolver ${marcados.size} itens` : "Registrar devolução"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Equipamento (novo ou existente)                                             */
/* -------------------------------------------------------------------------- */

export function ModalEquipamento({
  item,
  historico,
  admin,
  onClose,
  onFeito,
  onAtualizar,
  onEmprestar,
  onDevolver,
  onEditarRegistro,
}: {
  /** null = novo equipamento. */
  item: EquipamentoTela | null;
  historico: EmprestimoTela[];
  admin: boolean;
  onClose: () => void;
  /** Recarrega e fecha. */
  onFeito: () => void;
  /** Recarrega sem fechar (depois de trocar a foto). */
  onAtualizar: () => void;
  onEmprestar: (id: string) => void;
  onDevolver: (e: EmprestimoTela) => void;
  onEditarRegistro: (e: EmprestimoTela) => void;
}) {
  const [nome, setNome] = useState(item?.nome ?? "");
  const [espec, setEspec] = useState(item?.especificacao ?? "");
  const [novaFoto, setNovaFoto] = useState<{ file: File; url: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [pendente, start] = useTransition();

  const mudou = !item || nome.trim() !== item.nome || espec.trim() !== item.especificacao;

  function escolherFoto(file: File | undefined) {
    if (!file) return;
    setErro(null);
    if (!item) {
      // Novo: mostra a prévia e envia depois de criar.
      if (novaFoto) URL.revokeObjectURL(novaFoto.url);
      setNovaFoto({ file, url: URL.createObjectURL(file) });
      return;
    }
    setEnviandoFoto(true);
    enviarFoto(item.id, file).then((problema) => {
      setEnviandoFoto(false);
      if (problema) setErro(problema);
      else onAtualizar();
    });
  }

  function removerFoto() {
    if (!item) {
      if (novaFoto) URL.revokeObjectURL(novaFoto.url);
      setNovaFoto(null);
      return;
    }
    setEnviandoFoto(true);
    fetch(`/api/equipamentos/${item.id}/foto`, { method: "DELETE" })
      .then((r) => (r.ok ? onAtualizar() : setErro("Não consegui remover a foto.")))
      .catch(() => setErro("Sem conexão com o gestor."))
      .finally(() => setEnviandoFoto(false));
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    start(async () => {
      const r = await salvarEquipamento({ id: item?.id, nome, especificacao: espec });
      if (!r.ok) return setErro(r.erro);
      if (!item && novaFoto) {
        const problema = await enviarFoto(r.id, novaFoto.file);
        URL.revokeObjectURL(novaFoto.url);
        if (problema) {
          // O item já foi criado; avisa e deixa a foto para depois.
          setErro(`Equipamento criado, mas a foto não foi: ${problema}`);
          onAtualizar();
          return;
        }
      }
      onFeito();
    });
  }

  function excluir() {
    if (!item) return;
    start(async () => {
      const r = await excluirEquipamento(item.id);
      if (r.ok) onFeito();
      else setErro(r.erro);
    });
  }

  const fotoAtual = novaFoto?.url ?? item?.foto ?? null;
  const titulo = item ? `${etiqueta(item.numero)} · ${item.nome}` : "Novo equipamento";

  return (
    <Modal open onClose={onClose} title={titulo} width="max-w-2xl">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[240px_1fr]">
        {/* Foto */}
        <div>
          <div className="relative overflow-hidden rounded-lg border border-line">
            {fotoAtual ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fotoAtual} alt={nome} className="aspect-square w-full bg-surface object-cover" />
            ) : (
              <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 bg-surface text-faint">
                <Camera className="h-7 w-7" />
                <span className="text-[12px]">Sem foto</span>
              </div>
            )}
            {enviandoFoto && (
              <span className="absolute inset-0 flex items-center justify-center bg-ink/70 text-[12px] text-dim">
                Enviando…
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <label className="btn-ghost cursor-pointer !py-1 !text-[12px]">
              <Camera className="h-3.5 w-3.5" /> {fotoAtual ? "Trocar foto" : "Adicionar foto"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={enviandoFoto}
                onChange={(e) => {
                  escolherFoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {fotoAtual && (
              <button type="button" onClick={removerFoto} disabled={enviandoFoto} className="btn-ghost !py-1 !text-[12px]">
                Remover
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-faint">
            No celular, o botão abre a câmera. A foto é reduzida antes de enviar.
          </p>
        </div>

        {/* Dados */}
        <div className="min-w-0">
          <form onSubmit={salvar} className="space-y-3">
            <div>
              <label className={rotulo} htmlFor="eq-nome">
                Material
              </label>
              <input
                id="eq-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Microfone BOYA"
                className="field"
                maxLength={80}
                required
                autoFocus={!item}
              />
            </div>
            <div>
              <label className={rotulo} htmlFor="eq-espec">
                Especificação
              </label>
              <textarea
                id="eq-espec"
                value={espec}
                onChange={(e) => setEspec(e.target.value)}
                placeholder="Ex.: Tipo lapela; estojo preto"
                className="field min-h-[72px] resize-y"
                maxLength={400}
              />
            </div>
            <Erro>{erro}</Erro>
            <div className="flex items-center justify-end gap-2">
              {item && admin && (
                <span className="mr-auto">
                  <ConfirmarDuasVezes
                    rotulo={
                      <>
                        <Trash2 className="h-3.5 w-3.5" /> Excluir
                      </>
                    }
                    confirmar={
                      historico.length
                        ? `Excluir também ${historico.length} registro${historico.length === 1 ? "" : "s"}?`
                        : "Confirmar exclusão"
                    }
                    onConfirmar={excluir}
                    disabled={pendente}
                  />
                </span>
              )}
              <button type="button" onClick={onClose} className="btn-ghost">
                {item ? "Fechar" : "Cancelar"}
              </button>
              <button type="submit" className="btn-primary" disabled={pendente || !mudou || !nome.trim()}>
                {pendente ? "Salvando…" : item ? "Salvar" : "Cadastrar"}
              </button>
            </div>
          </form>

          {item && (
            <div className="mt-5 border-t border-line pt-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <BlocoSituacao aberto={item.aberto} />
                </div>
                {item.aberto ? (
                  <button type="button" onClick={() => onDevolver(item.aberto!)} className="btn-ghost !py-1.5 !text-[12px]">
                    <Undo2 className="h-3.5 w-3.5" /> Registrar devolução
                  </button>
                ) : (
                  <button type="button" onClick={() => onEmprestar(item.id)} className="btn-ghost !py-1.5 !text-[12px]">
                    <HandCoins className="h-3.5 w-3.5" /> Emprestar
                  </button>
                )}
              </div>

              <h3 className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                Histórico deste item
              </h3>
              {historico.length === 0 ? (
                <p className="text-[12px] text-faint">Ninguém pegou ainda.</p>
              ) : (
                <ul className="max-h-56 space-y-px overflow-y-auto">
                  {historico.map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => onEditarRegistro(e)}
                        className="group flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12px] hover:bg-surface"
                        title="Corrigir este registro"
                      >
                        <span className="w-12 shrink-0 text-muted">{mostrarDia(e.retirada, true)}</span>
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium text-text">{e.pessoa}</span>
                          {e.observacao && <span className="text-faint"> · {e.observacao}</span>}
                        </span>
                        <MarcaDevolvido e={e} />
                        <Pencil className="h-3 w-3 shrink-0 text-faint opacity-0 group-hover:opacity-100" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Corrigir um registro                                                        */
/* -------------------------------------------------------------------------- */

export function ModalRegistro({
  emprestimo,
  item,
  pessoas,
  onClose,
  onFeito,
}: {
  emprestimo: EmprestimoTela;
  item: EquipamentoTela | undefined;
  pessoas: string[];
  onClose: () => void;
  onFeito: () => void;
}) {
  const [pessoa, setPessoa] = useState(emprestimo.pessoa);
  const [retirada, setRetirada] = useState(emprestimo.retirada);
  const [prevista, setPrevista] = useState(emprestimo.prevista ?? "");
  const [devolvido, setDevolvido] = useState(emprestimo.devolvido ?? "");
  const [observacao, setObservacao] = useState(emprestimo.observacao);
  const [obsDevolucao, setObsDevolucao] = useState(emprestimo.obsDevolucao);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, start] = useTransition();

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    start(async () => {
      const r = await editarEmprestimo({
        id: emprestimo.id,
        pessoa,
        retirada,
        prevista: prevista || null,
        devolvido: devolvido || null,
        observacao,
        obsDevolucao,
      });
      if (r.ok) onFeito();
      else setErro(r.erro);
    });
  }

  function excluir() {
    start(async () => {
      const r = await excluirEmprestimo(emprestimo.id);
      if (r.ok) onFeito();
      else setErro(r.erro);
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? `Registro · ${etiqueta(item.numero)} ${item.nome}` : "Registro de empréstimo"}
      width="max-w-lg"
    >
      <form onSubmit={salvar} className="space-y-3.5">
        <div>
          <label className={rotulo} htmlFor="reg-pessoa">
            Responsável
          </label>
          <input
            id="reg-pessoa"
            list="equip-pessoas-reg"
            value={pessoa}
            onChange={(e) => setPessoa(e.target.value)}
            className="field"
            autoComplete="off"
            required
          />
          <datalist id="equip-pessoas-reg">
            {pessoas.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={rotulo} htmlFor="reg-ret">
              Entregue em
            </label>
            <input
              id="reg-ret"
              type="date"
              value={retirada}
              max={hoje()}
              onChange={(e) => setRetirada(e.target.value)}
              className="field !px-2"
              required
            />
          </div>
          <div>
            <label className={rotulo} htmlFor="reg-prev">
              Devolve até
            </label>
            <input
              id="reg-prev"
              type="date"
              value={prevista}
              min={retirada}
              onChange={(e) => setPrevista(e.target.value)}
              className="field !px-2"
            />
          </div>
          <div>
            <label className={rotulo} htmlFor="reg-dev">
              Devolvido em
            </label>
            <input
              id="reg-dev"
              type="date"
              value={devolvido}
              min={retirada}
              max={hoje()}
              onChange={(e) => setDevolvido(e.target.value)}
              className="field !px-2"
            />
          </div>
        </div>
        <p className="-mt-1 text-[11px] text-faint">Deixe &ldquo;Devolvido em&rdquo; vazio se o equipamento ainda não voltou.</p>
        <div>
          <label className={rotulo} htmlFor="reg-obs">
            Observação
          </label>
          <input
            id="reg-obs"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            className="field"
            maxLength={500}
          />
        </div>
        {devolvido && (
          <div>
            <label className={rotulo} htmlFor="reg-obsdev">
              Como voltou
            </label>
            <input
              id="reg-obsdev"
              value={obsDevolucao}
              onChange={(e) => setObsDevolucao(e.target.value)}
              className="field"
              maxLength={500}
            />
          </div>
        )}
        {(emprestimo.registradoPor || emprestimo.devolucaoPor) && (
          <p className="text-[11px] text-faint">
            {emprestimo.registradoPor && <>Registrado por {emprestimo.registradoPor}. </>}
            {emprestimo.devolucaoPor && <>Devolução registrada por {emprestimo.devolucaoPor}.</>}
          </p>
        )}

        <Erro>{erro}</Erro>

        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto">
            <ConfirmarDuasVezes
              rotulo={
                <>
                  <Trash2 className="h-3.5 w-3.5" /> Excluir registro
                </>
              }
              confirmar="Confirmar exclusão"
              onConfirmar={excluir}
              disabled={pendente}
            />
          </span>
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={pendente || !pessoa.trim()}>
            {pendente ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
