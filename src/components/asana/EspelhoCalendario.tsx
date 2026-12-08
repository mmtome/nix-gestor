"use client";

/**
 * Espelho do Asana no Calendário do projeto: a etiqueta de cada peça no dia,
 * e a barra com "Asana" (mostrar/esconder), a legenda dos tipos, a hora da
 * última leitura e o botão "Atualizar agora".
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Layers, Loader2, Paperclip, RefreshCw, TriangleAlert } from "lucide-react";
import { fmtTZ, zonedDayKey } from "@/lib/dates";
import { corDoTipo, type PecaCalendario, type StatusEspelho } from "@/lib/asana/espelhoVisual";

export function PillAsana({
  peca,
  onOpen,
  grande = false,
}: {
  peca: PecaCalendario;
  onOpen: () => void;
  /** Linha maior, para tocar com o dedo (lista do mês no celular). */
  grande?: boolean;
}) {
  const cor = corDoTipo(peca.tipo);
  const titulo = [
    peca.nome,
    peca.tipo,
    peca.concluida ? "concluída" : null,
    peca.etapasTotal ? `${peca.etapasFeitas}/${peca.etapasTotal} etapas` : null,
    peca.responsavel,
    peca.peloFim ? "sem prazo no Asana: no dia da conclusão" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex w-full cursor-pointer items-center rounded text-left leading-tight transition hover:brightness-125 ${
        grande ? "gap-2 px-2.5 py-2 text-[13px]" : "mb-0.5 gap-1 px-1.5 py-[3px] text-[10px]"
      } ${peca.concluida ? "opacity-75" : ""}`}
      style={{ backgroundColor: `${cor}26`, color: cor, borderLeft: `2px solid ${cor}` }}
      title={titulo}
    >
      {peca.concluida ? (
        <Check className={`${grande ? "h-3.5 w-3.5" : "h-2.5 w-2.5"} shrink-0`} strokeWidth={3} />
      ) : (
        <span className={`${grande ? "h-2 w-2" : "h-1.5 w-1.5"} shrink-0 rounded-sm`} style={{ backgroundColor: cor }} aria-hidden />
      )}
      {peca.hora && <span className="shrink-0 font-semibold opacity-80">{peca.hora}</span>}
      <span className="min-w-0 truncate">{peca.nome}</span>
      {peca.anexos > 0 && <Paperclip className={`ml-auto ${grande ? "h-3.5 w-3.5" : "h-2.5 w-2.5"} shrink-0 opacity-70`} aria-label={`${peca.anexos} arquivos`} />}
      {peca.etapasTotal > 0 && (
        <span className={`${peca.anexos > 0 ? "" : "ml-auto"} shrink-0 opacity-70`}>
          {peca.etapasFeitas}/{peca.etapasTotal}
        </span>
      )}
    </button>
  );
}

function quando(iso: string): string {
  const d = new Date(iso);
  return zonedDayKey(d) === zonedDayKey(new Date()) ? `hoje às ${fmtTZ(d, "HH:mm")}` : `em ${fmtTZ(d, "dd/MM")} às ${fmtTZ(d, "HH:mm")}`;
}

type Resposta = {
  ok?: boolean;
  erro?: string;
  error?: string;
  novas?: number;
  alteradas?: number;
  removidas?: number;
  lidas?: number;
  copiados?: number;
  faltamLer?: number;
  faltamCopiar?: number;
};

function mensagemDaResposta(r: Resposta): string {
  if (r.error) return r.error;
  if (r.ok === false) return r.erro ?? "Não deu para ler o Asana agora.";
  const partes: string[] = [];
  if (r.novas) partes.push(`${r.novas} ${r.novas === 1 ? "peça nova" : "peças novas"}`);
  if (r.alteradas) partes.push(`${r.alteradas} ${r.alteradas === 1 ? "alterada" : "alteradas"}`);
  if (r.removidas) partes.push(`${r.removidas} ${r.removidas === 1 ? "saiu" : "saíram"} do Asana`);
  if (r.copiados) partes.push(`${r.copiados} ${r.copiados === 1 ? "arquivo copiado" : "arquivos copiados"}`);
  let m = partes.length ? `Atualizado: ${partes.join(", ")}.` : "Atualizado: nada mudou no Asana.";
  const falta = (r.faltamLer ?? 0) + (r.faltamCopiar ?? 0);
  if (falta) {
    const coisas = [
      r.faltamLer ? `${r.faltamLer} ${r.faltamLer === 1 ? "peça" : "peças"} para ler` : null,
      r.faltamCopiar ? `${r.faltamCopiar} ${r.faltamCopiar === 1 ? "arquivo" : "arquivos"} para copiar` : null,
    ].filter(Boolean);
    m += ` Continua em segundo plano: ${coisas.join(" e ")}.`;
  }
  return m;
}

export function EspelhoControles({
  projectId,
  status,
  mostrar,
  onMostrar,
  noMes,
  tipos,
}: {
  projectId: string;
  status: StatusEspelho;
  mostrar: boolean;
  onMostrar: (v: boolean) => void;
  noMes: number;
  tipos: string[];
}) {
  const router = useRouter();
  const [indo, setIndo] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);

  async function atualizar() {
    setIndo(true);
    setAviso(null);
    try {
      const res = await fetch("/api/asana/sincronizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      const r = (await res.json().catch(() => ({ error: "Resposta inesperada do servidor." }))) as Resposta;
      setAviso({ texto: mensagemDaResposta(r), erro: !res.ok || r.ok === false });
      router.refresh();
    } catch {
      setAviso({ texto: "Sem conexão com o gestor. Tente de novo.", erro: true });
    } finally {
      setIndo(false);
    }
  }

  const leitura = indo || status.rodando
    ? "Lendo o Asana…"
    : status.lidaEm
      ? `Asana lido ${quando(status.lidaEm)}`
      : "Asana ainda não lido";

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        onClick={() => onMostrar(!mostrar)}
        aria-pressed={mostrar}
        className={`btn-ghost py-1 text-[12px] ${mostrar ? "border-accent text-accent" : ""}`}
        title="Mostrar ou esconder as peças do Asana"
      >
        <Layers className="h-3.5 w-3.5" />
        Asana ({noMes})
      </button>
      {mostrar && tipos.length > 0 && (
        <span className="hidden items-center gap-2.5 text-[11px] text-muted lg:flex">
          {tipos.map((t) => (
            <span key={t} className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: corDoTipo(t) }} aria-hidden />
              {t}
            </span>
          ))}
        </span>
      )}
      <span className="flex items-center gap-1.5 text-[11px] text-faint">
        {status.erro && !indo && (
          <span title={status.erro} className="inline-flex items-center text-warn">
            <TriangleAlert className="h-3.5 w-3.5" />
          </span>
        )}
        {leitura}
      </span>
      <button type="button" onClick={atualizar} disabled={indo} className="btn-ghost py-1 text-[12px]">
        {indo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        Atualizar agora
      </button>
      {aviso && (
        <span role="status" className={`basis-full text-[11px] ${aviso.erro ? "text-warn" : "text-muted"}`}>
          {aviso.texto}
        </span>
      )}
      {!aviso && status.erro && !indo && (
        <span className="basis-full text-[11px] text-warn">{status.erro}</span>
      )}
    </div>
  );
}

/** Projeto sem ligação com o Asana: um atalho discreto para a aba Asana. */
export function LigarAsana({ projectId }: { projectId: string }) {
  return (
    <Link
      href={`/projects/${projectId}/asana`}
      className="inline-flex items-center gap-1 text-[11px] text-faint transition hover:text-accent"
      title="Ligue um projeto do Asana para as peças aparecerem neste calendário"
    >
      <Layers className="h-3.5 w-3.5" />
      Trazer as peças do Asana
    </Link>
  );
}
