"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, Download, ExternalLink, Images, Loader2, X } from "lucide-react";
import { ETAPAS_FOTO, NOME_ETAPA, horaDe, inteiro, mostrarDia, normalizar, periodoPorExtenso, type Periodo } from "@/lib/ativacao/regras";
import { antesEDepois, type Filtros, type ItemFoto } from "@/lib/ativacao/visoes";
import { Symbol } from "@/components/brand/Logo";
import { BarraFiltros, BarraPeriodo, BotaoPlanilha, FiltroUrl, Vazio, baixarCsv, type OpcoesFiltro } from "./pecas";

const POR_PAGINA = 120;
const MAX_LIVRO = 240;
const MAX_ZIP = 400;

const COR_ETAPA: Record<string, string> = { montagem: "#B06BDB", acao: "#2FA08C", encerramento: "#C88500" };
const mini = (url: string) => `${url}${url.includes("?") ? "&" : "?"}mini=1`;
const slug = (t: string) =>
  normalizar(t)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "foto";

function Selo({ etapa }: { etapa: string }) {
  return (
    <span className="rounded px-1.5 py-px text-[10.5px] font-semibold text-[#15101A]" style={{ background: COR_ETAPA[etapa] }}>
      {NOME_ETAPA[etapa as keyof typeof NOME_ETAPA]}
    </span>
  );
}

export function FotosDasAcoes({ fotos, periodo, filtros, opcoes }: { fotos: ItemFoto[]; periodo: Periodo; filtros: Filtros; opcoes: OpcoesFiltro }) {
  const [modo, setModo] = useState<"grade" | "antes">("grade");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [aberta, setAberta] = useState<number | null>(null);
  const [zip, setZip] = useState<{ feitas: number; total: number } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [livro, setLivro] = useState(false);
  const livroRef = useRef<HTMLDivElement>(null);

  const acoes = new Set(fotos.map((f) => f.acaoId)).size;
  const pares = useMemo(() => antesEDepois(fotos), [fotos]);
  const grupos = useMemo(() => {
    const m = new Map<string, ItemFoto[]>();
    for (const f of fotos.slice(0, MAX_LIVRO)) m.set(f.acaoId, [...(m.get(f.acaoId) ?? []), f]);
    return [...m.values()];
  }, [fotos]);

  // Lightbox: setas e Esc.
  useEffect(() => {
    if (aberta === null) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberta(null);
      if (e.key === "ArrowRight") setAberta((i) => (i === null ? i : Math.min(fotos.length - 1, i + 1)));
      if (e.key === "ArrowLeft") setAberta((i) => (i === null ? i : Math.max(0, i - 1)));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberta, fotos.length]);

  // Livro: espera as fotos carregarem e abre a impressão.
  useEffect(() => {
    if (!livro || !livroRef.current) return;
    let cancelado = false;
    const imgs = [...livroRef.current.querySelectorAll("img")];
    Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise<void>((ok) => ((img.onload = () => ok()), (img.onerror = () => ok())))))).then(() => {
      if (cancelado) return;
      const fim = () => {
        setLivro(false);
        window.removeEventListener("afterprint", fim);
      };
      window.addEventListener("afterprint", fim);
      window.print();
    });
    return () => {
      cancelado = true;
    };
  }, [livro]);

  async function baixarZip() {
    setErro(null);
    const lista = fotos.slice(0, MAX_ZIP);
    setZip({ feitas: 0, total: lista.length });
    try {
      const { BlobReader, BlobWriter, ZipWriter, configure } = await import("@zip.js/zip.js");
      configure({ useWebWorkers: false });
      const escritor = new ZipWriter(new BlobWriter("application/zip"));
      const nomes = new Set<string>();
      for (const [k, f] of lista.entries()) {
        const r = await fetch(f.url);
        if (!r.ok) throw new Error(`Não consegui baixar uma foto (erro ${r.status}).`);
        const blob = await r.blob();
        const ext = blob.type.includes("svg") ? "svg" : "jpg";
        let nome = `${f.dia}_${slug(f.acaoTitulo)}_${slug(f.pessoa.nome)}_${f.etapa}`;
        let n = 1;
        while (nomes.has(`${nome}-${n}`)) n++;
        nome = `${nome}-${n}`;
        nomes.add(nome);
        await escritor.add(`${nome}.${ext}`, new BlobReader(blob), { level: 0 });
        setZip({ feitas: k + 1, total: lista.length });
      }
      const arquivo = await escritor.close();
      const url = URL.createObjectURL(arquivo);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fotos-ativacao-${periodo.de}-a-${periodo.ate}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui montar o .zip.");
    } finally {
      setZip(null);
    }
  }

  function planilha() {
    baixarCsv(
      `fotos-ativacao-${periodo.de}-a-${periodo.ate}`,
      ["Data da ação", "Ação", "Marca", "Evento", "Projeto", "Cidade", "Pessoa", "Etapa", "Enviada em"],
      fotos.map((f) => [mostrarDia(f.dia), f.acaoTitulo, f.marca, f.evento, f.projeto, f.cidade, f.pessoa.nome, NOME_ETAPA[f.etapa], `${mostrarDia(f.em.slice(0, 10))} ${horaDe(f.em)}`]),
    );
  }

  const atual = aberta !== null ? fotos[aberta] : null;

  return (
    <>
      <div className="mx-auto max-w-7xl print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BarraPeriodo periodo={periodo} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={() => setLivro(true)} disabled={!fotos.length || livro}>
              {livro ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />} Livro em PDF
            </button>
            <button type="button" className="btn-ghost" onClick={baixarZip} disabled={!fotos.length || !!zip}>
              {zip ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {zip ? `Juntando ${zip.feitas}/${zip.total}…` : "Baixar .zip"}
            </button>
            <BotaoPlanilha onClick={planilha} />
          </div>
        </div>
        <div className="mt-3">
          <BarraFiltros opcoes={opcoes} filtros={filtros} busca="Buscar ação, local, pessoa…">
            <FiltroUrl nome="etapa" rotulo="Todas as etapas" opcoes={ETAPAS_FOTO.map((x) => ({ valor: x, rotulo: NOME_ETAPA[x] }))} valor={filtros.etapa} />
          </BarraFiltros>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-muted">
            {periodoPorExtenso(periodo)} · <span className="text-text">{inteiro(fotos.length)}</span> foto(s) de {inteiro(acoes)} ação(ões)
            {fotos.length > MAX_ZIP && <> · o .zip leva as {MAX_ZIP} primeiras</>}
            {fotos.length > MAX_LIVRO && <> · o livro leva as {MAX_LIVRO} primeiras</>}
          </p>
          <div className="flex rounded-md border border-line p-0.5 text-[12px]">
            {(
              [
                ["grade", "Todas as fotos"],
                ["antes", "Antes e depois"],
              ] as const
            ).map(([id, rotulo]) => (
              <button
                key={id}
                type="button"
                onClick={() => setModo(id)}
                className={`rounded px-2.5 py-1 transition ${modo === id ? "bg-brand-soft font-semibold text-text" : "text-dim hover:text-text"}`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>
        {erro && <p className="mt-2 text-[12.5px] text-[#F2856B]">{erro}</p>}

        {!fotos.length ? (
          <div className="mt-4">
            <Vazio>Nenhuma foto neste período com esses filtros. As fotos chegam pelo app de campo (montagem, ação e encerramento).</Vazio>
          </div>
        ) : modo === "grade" ? (
          <>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {fotos.slice(0, limite).map((f, i) => (
                <li key={f.id} className="overflow-hidden rounded-[10px] border border-line bg-surface">
                  <button type="button" onClick={() => setAberta(i)} className="block w-full text-left">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={mini(f.url)} alt={`${NOME_ETAPA[f.etapa]} · ${f.acaoTitulo}`} loading="lazy" className="aspect-[4/3] w-full bg-surface2 object-cover" />
                    <div className="space-y-0.5 p-2">
                      <div className="flex items-center gap-1.5">
                        <Selo etapa={f.etapa} />
                        <span className="text-[11px] text-muted">
                          {mostrarDia(f.dia, true)} · {horaDe(f.em)}
                        </span>
                      </div>
                      <p className="truncate text-[12px] font-medium">{f.acaoTitulo}</p>
                      <p className="truncate text-[11px] text-muted">{[f.pessoa.nome, f.marca].filter(Boolean).join(" · ")}</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {fotos.length > limite && (
              <div className="mt-4 text-center">
                <button type="button" className="btn-ghost" onClick={() => setLimite((n) => n + POR_PAGINA)}>
                  <Images className="h-4 w-4" /> Mostrar mais ({inteiro(fotos.length - limite)})
                </button>
              </div>
            )}
          </>
        ) : pares.length ? (
          <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            {pares.map((g) => (
              <li key={g.chave} className="card p-3">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/ativacao/acoes/${g.base.acaoId}`} className="text-[13px] font-semibold hover:text-accent">
                    {g.base.acaoTitulo}
                  </Link>
                  <span className="text-[11.5px] text-muted">
                    {mostrarDia(g.base.dia)} · {g.base.pessoa.nome}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ["Antes (montagem)", g.antes],
                    ["Depois (encerramento)", g.depois],
                  ] as const).map(([rotulo, f]) => (
                    <figure key={rotulo}>
                      {f ? (
                        <button type="button" onClick={() => setAberta(fotos.findIndex((x) => x.id === f.id))} className="block w-full">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={mini(f.url)} alt={rotulo} loading="lazy" className="aspect-[4/3] w-full rounded-md bg-surface2 object-cover" />
                        </button>
                      ) : (
                        <div className="flex aspect-[4/3] items-center justify-center rounded-md border border-dashed border-line text-[11.5px] text-faint">sem foto</div>
                      )}
                      <figcaption className="mt-1 text-[11px] text-muted">{rotulo}</figcaption>
                    </figure>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <Vazio>Nenhum turno com foto de montagem ou de encerramento.</Vazio>
          </div>
        )}
      </div>

      {atual && aberta !== null && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0b080e]/95 print:hidden" role="dialog" aria-modal="true" aria-label="Foto ampliada">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Selo etapa={atual.etapa} />
                <span className="truncate text-[13.5px] font-semibold">{atual.acaoTitulo}</span>
              </div>
              <p className="truncate text-[12px] text-muted">
                {mostrarDia(atual.dia)} · enviada às {horaDe(atual.em)} · {atual.pessoa.nome}
                {atual.marca ? ` · ${atual.marca}` : ""}
                {atual.cidade ? ` · ${atual.cidade}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <span className="mr-2 text-[12px] tabular-nums text-muted">
                {aberta + 1} / {fotos.length}
              </span>
              <a href={atual.url} download className="btn-ghost px-2" title="Baixar esta foto">
                <Download className="h-4 w-4" />
              </a>
              <Link href={`/ativacao/acoes/${atual.acaoId}`} className="btn-ghost px-2" title="Abrir a ação">
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button type="button" className="btn-ghost px-2" onClick={() => setAberta(null)} aria-label="Fechar">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 pb-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={atual.url} alt={`${NOME_ETAPA[atual.etapa]} · ${atual.acaoTitulo}`} className="max-h-full max-w-full rounded-md object-contain" />
            <button
              type="button"
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-surface p-2 disabled:opacity-30"
              onClick={() => setAberta((i) => (i === null ? i : Math.max(0, i - 1)))}
              disabled={aberta === 0}
              aria-label="Foto anterior"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-surface p-2 disabled:opacity-30"
              onClick={() => setAberta((i) => (i === null ? i : Math.min(fotos.length - 1, i + 1)))}
              disabled={aberta === fotos.length - 1}
              aria-label="Próxima foto"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {livro && (
        <div ref={livroRef} className="livro-fotos">
          <header className="mb-5 flex items-start justify-between border-b border-[#e4dde9] pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8013A8]">Livro de fotos · Ativação</p>
              <h1 className="mt-1 text-[22px] font-semibold">{periodoPorExtenso(periodo)}</h1>
              <p className="text-[11px] text-[#5b5163]">
                {inteiro(Math.min(fotos.length, MAX_LIVRO))} foto(s) de {inteiro(grupos.length)} ação(ões)
              </p>
            </div>
            <div className="flex items-center gap-2 text-[#15101A]">
              <Symbol className="h-7 w-7" />
              <span className="text-[13px] font-semibold">Agência NIX</span>
            </div>
          </header>
          {grupos.map((g, k) => (
            <section key={g[0].acaoId} className={k ? "mt-6" : ""}>
              <div className="evitar-quebra mb-2 border-l-4 border-[#8013A8] pl-2">
                <h2 className="text-[14px] font-semibold">{g[0].acaoTitulo}</h2>
                <p className="text-[10.5px] text-[#5b5163]">{[mostrarDia(g[0].dia), g[0].cidade, g[0].marca, g[0].evento].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {g.map((f) => (
                  <figure key={f.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.url} alt={NOME_ETAPA[f.etapa]} className="aspect-[4/3] w-full rounded object-cover" />
                    <figcaption className="mt-1 text-[10px] text-[#5b5163]">
                      {NOME_ETAPA[f.etapa]} · {f.pessoa.nome} · {horaDe(f.em)}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
