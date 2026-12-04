"use client";

/**
 * Telas de ligação da aba Asana: conectar o token (administrador), escolher
 * os projetos do Asana deste projeto do gestor e a barra com os projetos
 * ligados (trocar / desconectar).
 */

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Link2, Loader2, Search, Unplug } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  conectarAsana,
  desconectarAsana,
  listarProjetosAsana,
  salvarProjetosAsana,
} from "@/actions/asana";
import type { ProjetoAsana } from "@/lib/asana/api";

/* ---------------------------------------------------------------- conectar */

export function ConectarAsana({ admin }: { admin: boolean }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [indo, iniciar] = useTransition();

  if (!admin) {
    return (
      <div className="card mx-auto mt-10 max-w-xl p-8 text-center">
        <KeyRound className="mx-auto h-6 w-6 text-accent" />
        <p className="mt-3 text-[14px] font-medium">O Asana ainda não foi conectado</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          Peça a um administrador do gestor para abrir esta aba e conectar o Asana (uma vez só, vale para todos os projetos).
        </p>
      </div>
    );
  }

  return (
    <div className="card mx-auto mt-10 max-w-xl p-8">
      <div className="flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-accent" />
        <h2 className="text-[15px] font-semibold">Conectar o Asana</h2>
      </div>
      <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
        Uma vez só, para o gestor inteiro. O gestor só lê o Asana, nunca escreve nada lá, e enxerga os projetos que a conta
        do token enxerga.
      </p>
      <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-[12.5px] leading-relaxed text-dim">
        <li>
          No Asana, abra{" "}
          <a href="https://app.asana.com/0/my-apps" target="_blank" rel="noreferrer" className="text-accent underline">
            app.asana.com/0/my-apps
          </a>
          .
        </li>
        <li>Clique em “Criar novo token”, dê o nome “NIX Gestor”, aceite os termos e copie.</li>
        <li>Cole abaixo e clique em Conectar. O token fica guardado cifrado.</li>
      </ol>
      <form
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setErro(null);
          iniciar(async () => {
            const r = await conectarAsana(token);
            if (!r.ok) return setErro(r.erro);
            setToken("");
            router.refresh();
          });
        }}
      >
        <label htmlFor="token-asana" className="sr-only">
          Token do Asana
        </label>
        <input
          id="token-asana"
          type="password"
          autoComplete="off"
          spellCheck={false}
          className="field"
          placeholder="Cole o token do Asana"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <button type="submit" className="btn-primary shrink-0" disabled={indo || token.trim().length < 20}>
          {indo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} Conectar
        </button>
      </form>
      {erro && <p className="mt-2 text-[12px] text-warn">{erro}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- escolher */

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Palavras que contam para sugerir: 4+ letras, sem as genéricas. */
function palavras(s: string) {
  const fora = new Set(["projeto", "projetos", "evento", "agencia", "2024", "2025", "2026", "2027"]);
  return semAcento(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !fora.has(w));
}

export function EscolherProjetosAsana({
  projectId,
  projetoGestor,
  atuais,
  aoSalvar,
}: {
  projectId: string;
  projetoGestor: string;
  atuais: { gid: string; nome: string }[];
  aoSalvar?: () => void;
}) {
  const router = useRouter();
  const [lista, setLista] = useState<ProjetoAsana[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState<Map<string, string>>(() => new Map(atuais.map((a) => [a.gid, a.nome])));
  const [salvando, iniciar] = useTransition();

  useEffect(() => {
    let vivo = true;
    listarProjetosAsana().then((r) => {
      if (!vivo) return;
      if (r.ok) setLista(r.projetos);
      else setErro(r.erro);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const chaves = useMemo(() => palavras(projetoGestor), [projetoGestor]);
  // Ordena pelos já ligados ao abrir (não pelos marcados agora: a lista não pula a cada clique).
  const ligados = useMemo(() => new Set(atuais.map((a) => a.gid)), [atuais]);
  const ordenada = useMemo(() => {
    if (!lista) return [];
    const q = semAcento(busca.trim());
    const filtrada = q ? lista.filter((p) => semAcento(`${p.nome} ${p.time ?? ""}`).includes(q)) : lista;
    const sugerido = (p: ProjetoAsana) => palavras(p.nome).some((w) => chaves.some((c) => w.startsWith(c) || c.startsWith(w)));
    return filtrada
      .map((p) => ({ ...p, sugerido: sugerido(p) }))
      .sort((a, b) => Number(ligados.has(b.gid)) - Number(ligados.has(a.gid)) || Number(b.sugerido) - Number(a.sugerido));
  }, [lista, busca, chaves, ligados]);

  function alternar(p: ProjetoAsana) {
    setMarcados((m) => {
      const n = new Map(m);
      if (n.has(p.gid)) n.delete(p.gid);
      else n.set(p.gid, p.nome);
      return n;
    });
  }

  function salvar() {
    setErro(null);
    iniciar(async () => {
      const r = await salvarProjetosAsana(
        projectId,
        [...marcados].map(([gid, nome]) => ({ gid, nome })),
      );
      if (!r.ok) return setErro(r.erro);
      aoSalvar?.();
      router.refresh();
    });
  }

  return (
    <div>
      <p className="text-[12.5px] leading-relaxed text-muted">
        Marque os projetos do Asana que são de <b className="text-text">{projetoGestor}</b>. Os números juntam todos os
        marcados. Os sugeridos têm o nome parecido.
      </p>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
        <label htmlFor="busca-asana" className="sr-only">
          Buscar projeto do Asana
        </label>
        <input
          id="busca-asana"
          className="field pl-8!"
          placeholder="Buscar pelo nome ou time"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      <div className="mt-3 max-h-[46vh] overflow-y-auto rounded-md border border-line">
        {!lista && !erro && (
          <p className="flex items-center gap-2 px-3 py-4 text-[12px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando os projetos no Asana…
          </p>
        )}
        {lista && !ordenada.length && <p className="px-3 py-4 text-[12px] text-muted">Nenhum projeto com esse nome.</p>}
        <ul>
          {ordenada.map((p) => {
            const marcado = marcados.has(p.gid);
            return (
              <li key={p.gid} className="border-t border-line first:border-t-0">
                <button
                  type="button"
                  onClick={() => alternar(p)}
                  aria-pressed={marcado}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] transition hover:bg-surface ${
                    marcado ? "bg-surface" : ""
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${
                      marcado ? "border-brand bg-brand text-white" : "border-faint"
                    }`}
                  >
                    {marcado && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-text">{p.nome}</span>
                  {p.sugerido && !marcado && (
                    <span className="rounded border border-line px-1.5 py-0.5 text-[10.5px] text-accent">sugerido</span>
                  )}
                  <span className="hidden shrink-0 text-[11px] text-faint sm:inline">{p.time ?? ""}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {erro && <p className="mt-2 text-[12px] text-warn">{erro}</p>}
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-[12px] text-muted">
          {marcados.size === 0 ? "Nenhum marcado" : marcados.size === 1 ? "1 projeto marcado" : `${marcados.size} projetos marcados`}
        </span>
        <button onClick={salvar} disabled={salvando || marcados.size === 0} className="btn-primary">
          {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Usar estes projetos
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ barra ligada */

export function VinculosAsana({
  projectId,
  projetoGestor,
  vinculos,
  conexao,
}: {
  projectId: string;
  projetoGestor: string;
  vinculos: { gid: string; nome: string }[];
  /** Só para administrador: de quem é o token e o workspace. */
  conexao: { conta: string | null; workspace: string | null; doAmbiente: boolean } | null;
}) {
  const router = useRouter();
  const [trocar, setTrocar] = useState(false);
  const [saindo, iniciar] = useTransition();

  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] text-muted print:hidden">
      <span>Projetos do Asana:</span>
      {vinculos.map((v) => (
        <a
          key={v.gid}
          href={`https://app.asana.com/0/${v.gid}/list`}
          target="_blank"
          rel="noreferrer"
          className="rounded-md border border-line bg-graphite px-2 py-0.5 text-dim transition hover:border-faint hover:text-text"
        >
          {v.nome}
        </a>
      ))}
      <button onClick={() => setTrocar(true)} className="text-accent underline-offset-2 hover:underline">
        Trocar
      </button>
      {conexao && (
        <span className="ml-auto flex items-center gap-2 text-faint">
          {conexao.doAmbiente
            ? "Token do Asana na variável ASANA_TOKEN"
            : `Asana de ${conexao.conta ?? "?"} · ${conexao.workspace ?? "?"}`}
          {!conexao.doAmbiente && (
            <button
              disabled={saindo}
              onClick={() => {
                if (!window.confirm("Desconectar o Asana do gestor inteiro? A aba Asana para de funcionar em todos os projetos até alguém conectar de novo.")) return;
                iniciar(async () => {
                  await desconectarAsana();
                  router.refresh();
                });
              }}
              className="inline-flex items-center gap-1 text-faint transition hover:text-warn"
            >
              <Unplug className="h-3 w-3" /> Desconectar
            </button>
          )}
        </span>
      )}
      <Modal open={trocar} onClose={() => setTrocar(false)} title="Projetos do Asana" width="max-w-2xl">
        {trocar && (
          <EscolherProjetosAsana
            projectId={projectId}
            projetoGestor={projetoGestor}
            atuais={vinculos}
            aoSalvar={() => setTrocar(false)}
          />
        )}
      </Modal>
    </div>
  );
}
