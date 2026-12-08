"use client";

import Link from "next/link";
import { MessageCircle, Wifi } from "lucide-react";
import { decimal, diaDe, horaDe, inteiro, mostrarDia, pct, periodoPorExtenso, reais, type Periodo } from "@/lib/ativacao/regras";
import { NOME_HOJE, type Filtros, type LinhaMonitor } from "@/lib/ativacao/visoes";
import { BarraFiltros, BarraPeriodo, BotaoPlanilha, FiltroUrl, Kpi, Vazio, baixarCsv, reaisCsv, type OpcoesFiltro } from "./pecas";

export const linkWhatsapp = (numero: string) => {
  const d = numero.replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.startsWith("55") ? d : `55${d}`}`;
};

export function quando(iso: string | null): string {
  if (!iso) return "—";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `hoje às ${horaDe(iso)}`;
  return `${mostrarDia(diaDe(iso), true)} às ${horaDe(iso)}`;
}

export function SeloHoje({ estado }: { estado: LinhaMonitor["hoje"]["estado"] }) {
  const s = NOME_HOJE[estado];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-[2px] text-[11px] font-semibold" style={{ color: s.cor, background: `${s.cor}1f` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.cor }} />
      {s.nome}
    </span>
  );
}

export function Promotoras({ linhas, periodo, filtros, opcoes }: { linhas: LinhaMonitor[]; periodo: Periodo; filtros: Filtros; opcoes: OpcoesFiltro }) {
  const emAcao = linhas.filter((l) => l.hoje.estado === "em_acao").length;
  const atrasadas = linhas.filter((l) => l.hoje.estado === "atrasada").length;
  const escaladasHoje = linhas.filter((l) => l.hoje.estado !== "sem_escala").length;
  const online = linhas.filter((l) => l.hoje.online).length;
  const aPagar = linhas.reduce((s, l) => s + l.cachesAPagar, 0);
  const comNota = linhas.filter((l) => l.presentes > 0);

  function planilha() {
    baixarCsv(
      `promotoras-${periodo.de}-a-${periodo.ate}`,
      [
        "Pessoa",
        "Cidade",
        "WhatsApp",
        "Hoje",
        "Detalhe de hoje",
        "Escalada (turnos)",
        "Presente (turnos)",
        "Horas em campo",
        "Pontualidade (%)",
        "Abordagens",
        "Vendas",
        "Conversão (%)",
        "Aceitação (1-5)",
        "Fotos completas (%)",
        "Ocorrências",
        "Nota (0-100)",
        "Cachês (R$)",
        "Pagos (R$)",
        "A pagar (R$)",
        "Último registro",
      ],
      linhas.map((l) => [
        l.nome,
        l.cidade,
        l.whatsapp,
        NOME_HOJE[l.hoje.estado].nome,
        l.hoje.texto === "—" ? "" : l.hoje.texto,
        l.escaladas,
        l.presentes,
        Number(l.horas.toFixed(1)),
        l.pontualidade !== null ? Number(l.pontualidade.toFixed(0)) : "",
        l.abordagens,
        l.vendas,
        l.conversao !== null ? Number(l.conversao.toFixed(1)) : "",
        l.aceitacao !== null ? Number(l.aceitacao.toFixed(1)) : "",
        l.fotos !== null ? Number(l.fotos.toFixed(0)) : "",
        l.ocorrencias,
        l.presentes ? l.nota : "",
        reaisCsv(l.caches),
        reaisCsv(l.cachesPagos),
        reaisCsv(l.cachesAPagar),
        l.ultimoRegistro ? `${mostrarDia(diaDe(l.ultimoRegistro))} ${horaDe(l.ultimoRegistro)}` : "",
      ]),
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BarraPeriodo periodo={periodo} />
        <BotaoPlanilha onClick={planilha} />
      </div>
      <div className="mt-3">
        <BarraFiltros opcoes={opcoes} filtros={filtros}>
          <FiltroUrl
            nome="situacao"
            rotulo="Qualquer situação hoje"
            opcoes={(Object.keys(NOME_HOJE) as (keyof typeof NOME_HOJE)[]).map((k) => ({ valor: k, rotulo: NOME_HOJE[k].nome }))}
            valor={filtros.situacao}
          />
        </BarraFiltros>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi rotulo="Escaladas hoje" valor={inteiro(escaladasHoje)} detalhe={`${inteiro(linhas.length)} pessoa(s) na lista`} />
        <Kpi rotulo="Em ação agora" valor={inteiro(emAcao)} cor="#2FA08C" />
        <Kpi rotulo="Atrasadas" valor={inteiro(atrasadas)} cor={atrasadas ? "#F2856B" : undefined} detalhe="sem check-in 60 min depois do início" />
        <Kpi rotulo="App aberto" valor={inteiro(online)} detalhe="nos últimos 5 minutos" />
        <Kpi
          rotulo="Nota média da equipe"
          valor={comNota.length ? inteiro(comNota.reduce((s, l) => s + l.nota, 0) / comNota.length) : "—"}
          detalhe={`no período · ${periodoPorExtenso(periodo)}`}
        />
        <Kpi rotulo="Cachês a pagar" valor={reais(aPagar, true)} cor={aPagar ? "#E8B04A" : undefined} detalhe={<Link href={`/ativacao/financeiro?de=${periodo.de}&ate=${periodo.ate}`} className="text-accent hover:underline">ver no Financeiro</Link>} />
      </div>

      {linhas.length ? (
        <div className="mt-4 overflow-x-auto rounded-[10px] border border-line">
          <table className="w-full min-w-[1120px] text-[12.5px]">
            <thead className="bg-surface text-left text-[11.5px] text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Pessoa</th>
                <th className="px-3 py-2 font-medium">Hoje</th>
                <th className="px-3 py-2 text-right font-medium">Presença</th>
                <th className="px-3 py-2 text-right font-medium">Horas</th>
                <th className="px-3 py-2 text-right font-medium">Pontualidade</th>
                <th className="px-3 py-2 text-right font-medium">Abordagens</th>
                <th className="px-3 py-2 text-right font-medium">Conversão</th>
                <th className="px-3 py-2 text-right font-medium">Aceitação</th>
                <th className="px-3 py-2 text-right font-medium">3 fotos</th>
                <th className="px-3 py-2 text-right font-medium">Cachê a pagar</th>
                <th className="px-3 py-2 font-medium">Último registro</th>
                <th className="px-3 py-2 text-right font-medium">Nota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {linhas.map((l) => {
                const zap = linkWhatsapp(l.whatsapp);
                return (
                  <tr key={l.id} className="align-top transition hover:bg-surface/60">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Link href={`/ativacao/promotoras/${l.id}?de=${periodo.de}&ate=${periodo.ate}`} className="font-medium hover:text-accent">
                          {l.nome}
                        </Link>
                        {zap && (
                          <a href={zap} target="_blank" rel="noreferrer" className="text-muted hover:text-ok" title="Abrir conversa no WhatsApp">
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="text-[11.5px] text-muted">
                        {l.cidade || "—"}
                        {!l.ativa && " · inativa"}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <SeloHoje estado={l.hoje.estado} />
                        {l.hoje.online && (
                          <span className="inline-flex items-center gap-0.5 text-[10.5px] text-ok" title="App aberto nos últimos 5 minutos">
                            <Wifi className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      {l.hoje.acaoId && (
                        <Link href={`/ativacao/acoes/${l.hoje.acaoId}`} className="mt-0.5 block max-w-[15rem] truncate text-[11.5px] text-muted hover:text-accent">
                          {l.hoje.texto}
                        </Link>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {l.presentes}/{l.escaladas}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{l.horas ? `${decimal(l.horas, 0)} h` : "—"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(l.pontualidade, 0)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{inteiro(l.abordagens)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(l.conversao)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{l.aceitacao !== null ? decimal(l.aceitacao) : "—"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(l.fotos, 0)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{l.cachesAPagar ? reais(l.cachesAPagar) : l.caches ? <span className="text-ok">pago</span> : "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[11.5px] text-muted">{quando(l.ultimoRegistro)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {l.presentes ? (
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-12 rounded-full bg-surface2">
                            <div className="h-1.5 rounded-full bg-[#6FDCA5]" style={{ width: `${l.nota}%` }} />
                          </div>
                          <span className="w-7 font-semibold tabular-nums">{l.nota}</span>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4">
          <Vazio>
            Ninguém na equipe com esses filtros. Cadastre as pessoas em{" "}
            <Link href="/ativacao/cadastros" className="text-accent underline">
              Cadastros
            </Link>
            .
          </Vazio>
        </div>
      )}
      <p className="mt-4 text-[11.5px] leading-relaxed text-faint">
        Nota de 0 a 100 no período: presença 40, pontualidade 30 (check-in até 10 min do início) e fotos completas 30. &quot;Atrasada&quot; só aparece quando o início mais 60 min passou sem check-in.
        Último registro = check-in, check-out, foto, ocorrência ou app aberto, o que for mais recente.
      </p>
    </div>
  );
}
