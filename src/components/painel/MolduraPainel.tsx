"use client";

/**
 * Barra do dashboard: período (atalhos + datas), Atualizar e Exportar PDF.
 *
 * O período mora na URL (?de=&ate=), então o link abre o mesmo recorte e o
 * servidor busca os números certos. Enquanto a Meta responde, a folha anterior
 * fica na tela, apagada — sem esqueleto piscando a cada troca.
 */

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, Download, Loader2, RefreshCw } from "lucide-react";
import {
  LIMITE_DIAS_ATRAS,
  PRESETS,
  hojeBR,
  periodoDoPreset,
  presetDoPeriodo,
  somarDias,
  type Periodo,
} from "@/lib/painel";

export function MolduraPainel({
  periodo,
  ajuste,
  projeto,
  podeExportar,
  fonte = "na API da Meta",
  tituloPdf = "Dashboard",
  limitarHistorico = true,
  children,
}: {
  periodo: Periodo;
  ajuste?: string;
  projeto: string;
  podeExportar: boolean;
  /** "Buscando {fonte}…" */
  fonte?: string;
  /** Começo do nome do arquivo PDF. */
  tituloPdf?: string;
  /** A Meta só guarda 2 anos; outras fontes não têm esse limite. */
  limitarHistorico?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const [pendente, iniciar] = useTransition();

  // O rascunho das datas segue o período da URL quando ele muda (atalho, voltar).
  const [visto, setVisto] = useState(periodo);
  const [de, setDe] = useState(periodo.de);
  const [ate, setAte] = useState(periodo.ate);
  if (visto.de !== periodo.de || visto.ate !== periodo.ate) {
    setVisto(periodo);
    setDe(periodo.de);
    setAte(periodo.ate);
  }

  const hoje = hojeBR();
  const ativo = presetDoPeriodo(periodo, hoje);
  const mudou = de !== periodo.de || ate !== periodo.ate;
  const valido = !!de && !!ate && de <= ate;

  function ir(p: Periodo, atualizar = false) {
    const q = new URLSearchParams({ de: p.de, ate: p.ate });
    // Com "atualizar" na URL o servidor ignora o que guardou; o valor alterna
    // para a URL sempre mudar e a navegação sempre acontecer.
    if (atualizar) q.set("atualizar", busca.get("atualizar") === "1" ? "2" : "1");
    iniciar(() => router.push(`${pathname}?${q}`, { scroll: false }));
  }

  function exportar() {
    // O Chrome usa o título da página como nome do arquivo PDF.
    const antes = document.title;
    document.title = `${tituloPdf} ${projeto} - ${periodo.de.split("-").reverse().join("-")} a ${periodo.ate
      .split("-")
      .reverse()
      .join("-")}`;
    window.print();
    document.title = antes;
  }

  return (
    <div className="h-full overflow-y-auto print:h-auto print:overflow-visible">
      <div className="z-20 border-b border-line bg-ink/90 backdrop-blur sm:sticky sm:top-0 print:hidden">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
          <CalendarRange className="hidden h-4 w-4 text-muted sm:block" />
          <div className="flex flex-wrap rounded-lg border border-line bg-graphite p-0.5" role="group" aria-label="Atalhos de período">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => ir(periodoDoPreset(p.id, hoje))}
                aria-pressed={ativo === p.id}
                className={`rounded-md px-2.5 py-1 text-[12px] transition ${
                  ativo === p.id ? "bg-brand font-semibold text-white" : "text-muted hover:bg-surface hover:text-text"
                }`}
              >
                {p.rotulo}
              </button>
            ))}
          </div>

          <form
            className="flex w-full items-center gap-1.5 sm:w-auto"
            onSubmit={(e) => {
              e.preventDefault();
              if (valido && mudou) ir({ de, ate });
            }}
          >
            <label className="sr-only" htmlFor="painel-de">
              De
            </label>
            <input
              id="painel-de"
              type="date"
              value={de}
              min={limitarHistorico ? somarDias(hoje, -LIMITE_DIAS_ATRAS) : undefined}
              max={ate || hoje}
              onChange={(e) => setDe(e.target.value)}
              className="field min-w-0 flex-1 px-2! py-1.5! text-[16px]! sm:w-[138px] sm:flex-none sm:px-3! sm:text-[12.5px]!"
            />
            <span className="text-[12px] text-muted">a</span>
            <label className="sr-only" htmlFor="painel-ate">
              Até
            </label>
            <input
              id="painel-ate"
              type="date"
              value={ate}
              min={de}
              max={hoje}
              onChange={(e) => setAte(e.target.value)}
              className="field min-w-0 flex-1 px-2! py-1.5! text-[16px]! sm:w-[138px] sm:flex-none sm:px-3! sm:text-[12.5px]!"
            />
            <button type="submit" disabled={!valido || !mudou || pendente} className="btn-ghost shrink-0 py-1.5 text-[12.5px]">
              Aplicar
            </button>
          </form>

          <div className="ml-auto flex items-center gap-2">
            {pendente && (
              <span className="flex items-center gap-1.5 text-[12px] text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando {fonte}…
              </span>
            )}
            <button
              onClick={() => ir(periodo, true)}
              disabled={pendente}
              className="btn-ghost py-1.5 text-[12.5px]"
              title={`Busca os números de novo ${fonte} (os últimos ficam guardados por 10 minutos)`}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Atualizar
            </button>
            <button
              onClick={exportar}
              disabled={pendente || !podeExportar}
              className="btn-primary py-1.5 text-[12.5px]"
              title="Abre a impressão: escolha “Salvar como PDF”"
            >
              <Download className="h-3.5 w-3.5" /> Exportar PDF
            </button>
          </div>
        </div>
        {ajuste && <p className="mx-auto max-w-[1400px] px-4 pb-2 sm:px-6 text-[11.5px] text-warn">{ajuste}</p>}
      </div>

      <div
        className={`mx-auto max-w-[1400px] px-6 py-6 transition-opacity duration-200 print:max-w-none print:p-0 ${
          pendente ? "pointer-events-none opacity-45" : ""
        }`}
        aria-busy={pendente}
      >
        {children}
      </div>
    </div>
  );
}
