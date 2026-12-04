"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Clock, ImagePlus, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { diasEntre, hoje, mostrarDia, situacao, type EmprestimoTela } from "@/lib/equipamentos";

/* Peças da aba Equipamentos: foto, selo de situação, envio de foto e o botão
   de confirmar com dois cliques (sem confirm(), que trava o navegador). */

/** Cores da situação, sempre com ícone e texto junto (nunca só a cor). */
export const COR = {
  disponivel: "#6FDCA5",
  emprestado: "#FFAB00",
  atrasado: "#FF6B6B",
} as const;

const NOME_SITUACAO = { disponivel: "Disponível", emprestado: "Emprestado", atrasado: "Atrasado" } as const;
const ICONE_SITUACAO = { disponivel: Check, emprestado: Clock, atrasado: TriangleAlert } as const;

/** Dias de atraso de um empréstimo em aberto (0 se não está atrasado). */
export function diasDeAtraso(e: Pick<EmprestimoTela, "prevista" | "devolvido">): number {
  return situacao(e) === "atrasado" && e.prevista ? diasEntre(e.prevista, hoje()) : 0;
}

/** Selo de situação (ícone + texto). Na foto do cartão vai com fundo escuro. */
export function SeloSituacao({ aberto, naFoto = false }: { aberto: EmprestimoTela | null; naFoto?: boolean }) {
  const s = situacao(aberto);
  const Icone = ICONE_SITUACAO[s];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-[2px] text-[10.5px] font-semibold uppercase tracking-wide ${
        naFoto ? "bg-ink/90 shadow" : ""
      }`}
      style={{ color: COR[s], ...(naFoto ? {} : { backgroundColor: `${COR[s]}1f` }) }}
    >
      <Icone className="h-3 w-3" /> {NOME_SITUACAO[s]}
    </span>
  );
}

/**
 * Situação completa: com quem está (nome inteiro, sem cortar), quando foi
 * entregue, até quando devolve e o atraso. Disponível vira uma linha só.
 */
export function BlocoSituacao({ aberto }: { aberto: EmprestimoTela | null }) {
  const s = situacao(aberto);
  if (s === "disponivel" || !aberto) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: COR.disponivel }}>
        <Check className="h-3.5 w-3.5" /> Disponível
      </span>
    );
  }
  const cor = COR[s];
  const atraso = diasDeAtraso(aberto);
  return (
    <div className="rounded-md border-l-[3px] px-2.5 py-2" style={{ borderColor: cor, backgroundColor: `${cor}14` }}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: cor }}>
        {s === "atrasado" ? "Atrasado · responsável" : "Emprestado · responsável"}
      </div>
      <div className="mt-0.5 break-words text-[13px] font-semibold leading-snug text-text">{aberto.pessoa}</div>
      <div className="mt-0.5 text-[11px] leading-snug text-dim">
        Entregue em {mostrarDia(aberto.retirada, true)}
        {aberto.prevista && <> · devolve até {mostrarDia(aberto.prevista, true)}</>}
      </div>
      {atraso > 0 && (
        <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium" style={{ color: cor }}>
          <TriangleAlert className="h-3 w-3" /> {atraso === 1 ? "1 dia" : `${atraso} dias`} de atraso
        </div>
      )}
    </div>
  );
}

/** Marca "Devolvido?": ✓ Sim com a data, ou ✗ Não (vermelho se atrasado). */
export function MarcaDevolvido({ e }: { e: EmprestimoTela }) {
  if (e.devolvido) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-medium" style={{ color: COR.disponivel }}>
        <Check className="h-3.5 w-3.5" /> Sim
        <span className="font-normal text-dim">· {mostrarDia(e.devolvido, true)}</span>
      </span>
    );
  }
  const atrasado = situacao(e) === "atrasado";
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold"
      style={{ color: atrasado ? COR.atrasado : COR.emprestado }}
    >
      <X className="h-3.5 w-3.5" /> Não{atrasado && <span className="font-normal">· atrasado</span>}
    </span>
  );
}

/** Foto do equipamento ou o espaço vazio. */
export function Foto({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-surface text-faint ${className}`}>
        <ImagePlus className="h-5 w-5" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" className={`bg-surface object-cover ${className}`} />
  );
}

/**
 * Espaço de foto que abre o seletor de arquivo (no celular, oferece a câmera).
 * Envia na hora e chama onEnviado para recarregar a página.
 */
export function EscolherFoto({
  equipamentoId,
  onEnviado,
  className = "",
  children,
}: {
  equipamentoId: string;
  onEnviado: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function escolher(file: File | undefined) {
    if (!file) return;
    setEnviando(true);
    setErro(null);
    const problema = await enviarFoto(equipamentoId, file);
    setEnviando(false);
    if (input.current) input.current.value = "";
    if (problema) setErro(problema);
    else onEnviado();
  }

  return (
    <label className={`relative block cursor-pointer ${className}`} title="Adicionar foto">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={enviando}
        onChange={(e) => escolher(e.target.files?.[0])}
      />
      {children}
      {enviando && (
        <span className="absolute inset-0 flex items-center justify-center bg-ink/70 text-[12px] text-dim">
          <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" /> Enviando…
        </span>
      )}
      {erro && (
        <span className="absolute inset-x-0 bottom-0 bg-[#3a1418]/95 px-2 py-1.5 text-[11px] leading-snug text-[#ffb4b4]">
          {erro}
        </span>
      )}
    </label>
  );
}

/** Reduz a foto no navegador (lado maior 1600 px, JPEG) e envia. Devolve o erro ou null. */
export async function enviarFoto(equipamentoId: string, file: File): Promise<string | null> {
  if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) return "Escolha um arquivo de imagem.";
  const corpo = await reduzir(file);
  const fd = new FormData();
  fd.append("foto", corpo, "foto.jpg");
  try {
    const r = await fetch(`/api/equipamentos/${equipamentoId}/foto`, { method: "POST", body: fd });
    if (r.ok) return null;
    const j = (await r.json().catch(() => null)) as { error?: string } | null;
    return j?.error ?? `Não consegui enviar a foto (erro ${r.status}).`;
  } catch {
    return "Sem conexão com o gestor. Tente de novo.";
  }
}

async function reduzir(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k);
    const h = Math.round(bmp.height * k);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.86));
    return blob ?? file;
  } catch {
    // Formato que o navegador não abre (ex.: HEIC no Chrome): manda o original e o servidor tenta.
    return file;
  }
}

/** Botão destrutivo: o 1º clique pede confirmação, o 2º executa. Volta sozinho em 4 s. */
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

/** Mensagem de erro dos formulários. */
export function Erro({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="rounded-md border border-[#6b2530] bg-[#2a1216] px-3 py-2 text-[12px] text-[#ffb4b4]">{children}</p>
  );
}
