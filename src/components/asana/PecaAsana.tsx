"use client";

/**
 * Painel de uma peça do espelho do Asana (abre ao clicar no Calendário):
 * situação, prazo, etapas, arquivos copiados (imagens, vídeos e o resto),
 * descrição, campos e comentários. Só leitura: muda-se no Asana.
 */

import { useEffect, useState } from "react";
import {
  Check,
  Circle,
  Download,
  ExternalLink,
  FileText,
  Film,
  ImageIcon,
  Loader2,
  MessageSquare,
  Paperclip,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { fmtTZ } from "@/lib/dates";
import { corDoTipo } from "@/lib/asana/espelhoVisual";

type Etapa = {
  gid: string;
  nome: string;
  etapa: string;
  responsavel: string | null;
  concluida: boolean;
  concluidaEm: string | null;
  prazoDia: string | null;
  prazoHora: string | null;
};
type Comentario = { autor: string | null; texto: string; em: string };
type Anexo = {
  id: string;
  nome: string;
  classe: "imagem" | "video" | "pdf" | "outro";
  tamanho: number | null;
  etapaNome: string | null;
  criadoEm: string;
  copiado: boolean;
  mini: boolean;
  host: string;
  link: string | null;
  erro: string | null;
  desistiu: boolean;
};
type Detalhe = {
  id: string;
  nome: string;
  tipo: string | null;
  origemNome: string;
  secao: string | null;
  url: string | null;
  descricao: string | null;
  etiquetas: string[];
  responsavel: string | null;
  criadaPor: string | null;
  criadaEm: string;
  prazoDia: string | null;
  prazoHora: string | null;
  concluida: boolean;
  concluidaEm: string | null;
  concluidaPor: string | null;
  campos: { nome: string; valor: string }[] | null;
  etapas: Etapa[] | null;
  comentarios: Comentario[] | null;
  detalheEm: string | null;
  atualizadaEm: string;
  anexos: Anexo[];
};

const dataHora = (iso: string) => fmtTZ(new Date(iso), "dd/MM/yyyy 'às' HH:mm");
const prazoDe = (x: { prazoDia: string | null; prazoHora: string | null }) =>
  x.prazoHora ? dataHora(x.prazoHora) : x.prazoDia ? x.prazoDia.split("-").reverse().join("/") : null;

function tamanho(b: number | null): string | null {
  if (!b) return null;
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

const NOME_DO_HOST: Record<string, string> = {
  gdrive: "Google Drive",
  dropbox: "Dropbox",
  onedrive: "OneDrive",
  box: "Box",
  vimeo: "Vimeo",
  external: "link externo",
};

/** Texto com os endereços clicáveis. */
function ComLinks({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/[^\s<>()]+)/g);
  return (
    <>
      {partes.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all text-accent underline-offset-2 hover:underline">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function Arquivo({ a }: { a: Anexo }) {
  const src = `/api/asana/anexo/${a.id}`;
  const legenda = [a.etapaNome, tamanho(a.tamanho)].filter(Boolean).join(" · ");

  let quadro: React.ReactNode;
  if (a.copiado && a.classe === "imagem") {
    quadro = (
      <a href={src} target="_blank" rel="noreferrer" className="block bg-ink" title="Abrir em tamanho real">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.mini ? `${src}?mini=1` : src} alt={a.nome} loading="lazy" className="h-40 w-full object-contain" />
      </a>
    );
  } else if (a.copiado && a.classe === "video") {
    quadro = <video src={src} controls preload="metadata" className="h-40 w-full bg-black object-contain" />;
  } else {
    const Icone = a.classe === "imagem" ? ImageIcon : a.classe === "video" ? Film : a.classe === "pdf" ? FileText : Paperclip;
    let situacao: string;
    if (a.copiado) situacao = a.classe === "pdf" ? "PDF" : "Arquivo";
    else if (a.host !== "asana") situacao = `No ${NOME_DO_HOST[a.host] ?? a.host}: só o link`;
    else if (a.desistiu) situacao = a.erro ?? "Não deu para copiar; fica o link do Asana.";
    else situacao = "Copiando do Asana…";
    quadro = (
      <div className="flex h-40 flex-col items-center justify-center gap-2 bg-ink px-3 text-center">
        <Icone className="h-6 w-6 text-faint" />
        <span className="text-[11px] leading-snug text-muted">{situacao}</span>
      </div>
    );
  }

  return (
    <figure className="overflow-hidden rounded-lg border border-line bg-graphite">
      {quadro}
      <figcaption className="flex items-start gap-2 px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-medium" title={a.nome}>
            {a.nome}
          </p>
          {legenda && <p className="truncate text-[10.5px] text-faint">{legenda}</p>}
        </div>
        {a.copiado ? (
          <a href={`${src}?baixar=1`} className="shrink-0 rounded p-1 text-muted transition hover:bg-surface hover:text-text" title="Baixar" aria-label={`Baixar ${a.nome}`}>
            <Download className="h-3.5 w-3.5" />
          </a>
        ) : (
          a.link && (
            <a href={a.link} target="_blank" rel="noreferrer" className="shrink-0 rounded p-1 text-muted transition hover:bg-surface hover:text-text" title="Abrir o original" aria-label={`Abrir ${a.nome} no original`}>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )
        )}
      </figcaption>
    </figure>
  );
}

function Secao({ titulo, children, extra }: { titulo: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
        {titulo}
        {extra}
      </h3>
      {children}
    </section>
  );
}

export function PecaAsana({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [dados, setDados] = useState<{ id: string; peca?: Detalhe; erro?: string } | null>(null);

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    fetch(`/api/asana/peca/${id}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!vivo) return;
        setDados(r.ok ? { id, peca: j as Detalhe } : { id, erro: (j as { error?: string }).error ?? "Não deu para abrir a peça." });
      })
      .catch(() => vivo && setDados({ id, erro: "Sem conexão com o gestor." }));
    return () => {
      vivo = false;
    };
  }, [id]);

  const atual = dados?.id === id ? dados : null;
  const p = atual?.peca;
  const cor = corDoTipo(p?.tipo ?? null);

  return (
    <Modal open={!!id} onClose={onClose} title={p?.nome ?? "Peça do Asana"} width="max-w-3xl">
      {!atual && (
        <div className="flex items-center gap-2 py-10 text-[13px] text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Abrindo a peça…
        </div>
      )}
      {atual?.erro && <p className="py-6 text-[13px] text-warn">{atual.erro}</p>}
      {p && (
        <div className="max-h-[70vh] overflow-y-auto pr-1">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {p.tipo && (
              <span className="rounded px-2 py-0.5 font-medium" style={{ backgroundColor: `${cor}26`, color: cor }}>
                {p.tipo}
              </span>
            )}
            {p.concluida ? (
              <span className="inline-flex items-center gap-1 rounded bg-surface px-2 py-0.5 text-text">
                <Check className="h-3 w-3" strokeWidth={3} /> Concluída
                {p.concluidaEm ? ` em ${dataHora(p.concluidaEm)}` : ""}
                {p.concluidaPor ? ` por ${p.concluidaPor}` : ""}
              </span>
            ) : (
              <span className="rounded bg-surface px-2 py-0.5 text-muted">Em aberto</span>
            )}
            {p.url && (
              <a href={p.url} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-accent underline-offset-2 hover:underline">
                Abrir no Asana <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px] sm:grid-cols-3">
            <div>
              <dt className="text-[10.5px] uppercase tracking-wider text-faint">Prazo</dt>
              <dd>{prazoDe(p) ?? "Sem prazo"}</dd>
            </div>
            <div>
              <dt className="text-[10.5px] uppercase tracking-wider text-faint">Responsável</dt>
              <dd>{p.responsavel ?? "Ninguém"}</dd>
            </div>
            <div>
              <dt className="text-[10.5px] uppercase tracking-wider text-faint">No Asana</dt>
              <dd className="truncate" title={[p.origemNome, p.secao].filter(Boolean).join(" › ")}>
                {p.origemNome}
                {p.secao ? ` › ${p.secao}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[10.5px] uppercase tracking-wider text-faint">Pedido</dt>
              <dd>
                {dataHora(p.criadaEm)}
                {p.criadaPor ? ` por ${p.criadaPor}` : ""}
              </dd>
            </div>
            {p.etiquetas.length > 0 && (
              <div className="col-span-2">
                <dt className="text-[10.5px] uppercase tracking-wider text-faint">Etiquetas</dt>
                <dd>{p.etiquetas.join(", ")}</dd>
              </div>
            )}
            {(p.campos ?? []).map((c) => (
              <div key={c.nome}>
                <dt className="truncate text-[10.5px] uppercase tracking-wider text-faint">{c.nome}</dt>
                <dd>{c.valor}</dd>
              </div>
            ))}
          </dl>

          {!p.detalheEm && (
            <p className="mt-5 rounded-lg border border-line bg-graphite px-3 py-2 text-[12px] text-muted">
              As etapas, os arquivos e os comentários desta peça ainda estão sendo lidos do Asana. Volte daqui a pouco.
            </p>
          )}

          {p.anexos.length > 0 && (
            <Secao titulo={`Arquivos (${p.anexos.length})`}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {p.anexos.map((a) => (
                  <Arquivo key={a.id} a={a} />
                ))}
              </div>
            </Secao>
          )}

          {p.etapas && p.etapas.length > 0 && (
            <Secao titulo={`Etapas (${p.etapas.filter((e) => e.concluida).length}/${p.etapas.length})`}>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {p.etapas.map((e) => (
                  <li key={e.gid} className="flex items-center gap-2.5 px-3 py-2 text-[12.5px]">
                    {e.concluida ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={3} aria-label="feita" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 shrink-0 text-faint" aria-label="aberta" />
                    )}
                    <span className={`min-w-0 flex-1 truncate ${e.concluida ? "text-muted" : ""}`} title={e.nome}>
                      {e.nome}
                    </span>
                    <span className="hidden w-32 shrink-0 truncate text-[11.5px] text-muted sm:block">{e.responsavel ?? "—"}</span>
                    <span className="w-44 shrink-0 text-right text-[11px] text-faint">
                      {e.concluida && e.concluidaEm ? `feita ${dataHora(e.concluidaEm)}` : prazoDe(e) ? `prazo ${prazoDe(e)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          {p.descricao && (
            <Secao titulo="Descrição">
              <div className="whitespace-pre-wrap break-words rounded-lg border border-line bg-graphite px-3 py-2.5 text-[12.5px] leading-relaxed">
                <ComLinks texto={p.descricao} />
              </div>
            </Secao>
          )}

          {p.comentarios && p.comentarios.length > 0 && (
            <Secao titulo={`Comentários (${p.comentarios.length})`} extra={<MessageSquare className="h-3 w-3" />}>
              <ul className="space-y-2.5">
                {p.comentarios.map((c, i) => (
                  <li key={i} className="rounded-lg border border-line px-3 py-2">
                    <p className="text-[11px] text-faint">
                      <span className="font-medium text-muted">{c.autor ?? "Alguém"}</span> · {dataHora(c.em)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed">
                      <ComLinks texto={c.texto} />
                    </p>
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          <p className="mt-6 border-t border-line pt-3 text-[11px] text-faint">
            Espelho do Asana{p.detalheEm ? `, lido em ${dataHora(p.detalheEm)}` : ""}. Para mudar algo, edite no Asana: o gestor só lê.
          </p>
        </div>
      )}
    </Modal>
  );
}
