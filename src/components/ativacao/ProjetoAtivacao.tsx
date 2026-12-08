import Link from "next/link";
import { CalendarDays, Megaphone, Plus } from "lucide-react";
import { hojeBR, horario, inteiro, mostrarDia, nomeDiaDaSemana, pct, reais, situacaoExibida, type AcaoTela } from "@/lib/ativacao/regras";
import type { ResumoProjeto } from "@/lib/ativacao/visoes";
import { Cartao, Kpi, Secao, Vazio } from "./pecas";

/* Aba "Ativação" dentro de um projeto do gestor. Componente de servidor: só mostra e leva para a aba Ativação. */

type EventoDoProjeto = { id: string; nome: string; cidade: string; uf: string; inicio: string | null; fim: string | null; orcamento: number | null; acoes: number };

function LinhaAcao({ a }: { a: AcaoTela }) {
  const s = situacaoExibida(a);
  return (
    <li className="flex items-center gap-3 py-2 text-[12.5px]">
      <div className="w-14 shrink-0">
        <div className="font-medium tabular-nums">{mostrarDia(a.dia, true)}</div>
        <div className="text-[11px] capitalize text-muted">{nomeDiaDaSemana(a.dia).slice(0, 3)}</div>
      </div>
      <div className="min-w-0 flex-1">
        <Link href={`/ativacao/acoes/${a.id}`} className="block truncate font-medium hover:text-accent">
          {a.titulo}
        </Link>
        <div className="truncate text-[11.5px] text-muted">{[horario(a.inicio, a.fim), a.evento?.nome, a.marca?.nome].filter(Boolean).join(" · ")}</div>
      </div>
      <span className="shrink-0 rounded-full px-2 py-[2px] text-[11px] font-semibold" style={{ color: s.cor, background: `${s.cor}1f` }}>
        {s.nome}
      </span>
    </li>
  );
}

export function ProjetoAtivacao({ projectId, eventos, acoes, resumo }: { projectId: string; eventos: EventoDoProjeto[]; acoes: AcaoTela[]; resumo: ResumoProjeto }) {
  const hoje = hojeBR();
  const proximas = acoes.filter((a) => a.dia >= hoje && ["aprovada", "pendente", "ajuste", "rascunho"].includes(a.situacao)).slice(0, 8);
  const ultimas = acoes
    .filter((a) => a.dia <= hoje && ["realizada", "nao_realizada", "cancelada"].includes(a.situacao))
    .reverse()
    .slice(0, 8);
  const r = resumo.resultado;
  const f = resumo.financeiro;
  const primeiraData = acoes[0]?.dia;
  const ultimaData = acoes.at(-1)?.dia;
  const painel = primeiraData && ultimaData ? `/ativacao?projeto=${projectId}&de=${primeiraData}&ate=${ultimaData}` : `/ativacao?projeto=${projectId}`;

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-semibold">
              <Megaphone className="h-4 w-4 text-accent" /> Ativação deste projeto
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted">Ações de campo dos eventos ligados a este projeto: equipe, check-in, fotos, números e dinheiro.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {eventos.length > 0 && (
              <>
                <Link href={painel} className="btn-ghost">
                  Ver no painel
                </Link>
                <Link href={`/ativacao/financeiro?projeto=${projectId}${primeiraData ? `&de=${primeiraData}&ate=${ultimaData}` : ""}`} className="btn-ghost">
                  Financeiro
                </Link>
                <Link href={`/ativacao/acoes?nova=1&evento=${eventos[0].id}`} className="btn-primary">
                  <Plus className="h-4 w-4" /> Nova ação
                </Link>
              </>
            )}
          </div>
        </div>

        {eventos.length === 0 ? (
          <div className="mt-5">
            <Vazio>
              Este projeto ainda não tem evento de ativação. Cadastre um em{" "}
              <Link href="/ativacao/cadastros" className="text-accent underline">
                Ativação › Cadastros
              </Link>{" "}
              e escolha este projeto: as ações do evento aparecem aqui.
            </Vazio>
          </div>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi rotulo="Ações" valor={inteiro(resumo.acoes)} detalhe={`${resumo.realizadas} realizada(s) · ${resumo.proximas} por vir`} />
              <Kpi rotulo="Pessoas abordadas" valor={inteiro(r.abordagens)} detalhe={`${inteiro(r.amostras)} amostras · ${inteiro(r.vendas)} vendas`} />
              <Kpi rotulo="Gasto × retorno" valor={reais(f.gasto, true)} detalhe={`retorno ${reais(f.retorno, true)} · ROI ${pct(f.roi, 0)}`} />
              <Kpi rotulo="Pontualidade da equipe" valor={pct(resumo.pontualidade, 0)} detalhe={`${inteiro(resumo.fotos)} foto(s) de campo`} />
            </div>

            <Secao titulo="Eventos do projeto">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {eventos.map((e) => (
                  <div key={e.id} className="card flex items-start gap-3 p-3.5">
                    <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/ativacao/acoes?evento=${e.id}${e.inicio ? `&de=${e.inicio}&ate=${e.fim ?? e.inicio}` : ""}`} className="block truncate text-[13.5px] font-semibold hover:text-accent">
                        {e.nome}
                      </Link>
                      <div className="text-[12px] text-muted">
                        {[e.inicio && `${mostrarDia(e.inicio, true)}${e.fim && e.fim !== e.inicio ? ` a ${mostrarDia(e.fim, true)}` : ""}`, e.cidade && `${e.cidade}${e.uf ? `/${e.uf}` : ""}`]
                          .filter(Boolean)
                          .join(" · ") || "sem data"}
                      </div>
                      <div className="mt-1 text-[12px] text-dim">
                        {e.acoes} ação(ões){e.orcamento !== null && ` · orçamento ${reais(e.orcamento, true)}`}
                      </div>
                      <Link href={`/ativacao/acoes?nova=1&evento=${e.id}`} className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
                        <Plus className="h-3 w-3" /> ação neste evento
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </Secao>

            <div className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Cartao titulo="Próximas ações" nota={resumo.proximas > proximas.length ? `${proximas.length} de ${resumo.proximas}` : undefined}>
                {proximas.length ? <ul className="divide-y divide-line">{proximas.map((a) => <LinhaAcao key={a.id} a={a} />)}</ul> : <Vazio>Nenhuma ação marcada daqui para frente.</Vazio>}
              </Cartao>
              <Cartao titulo="Últimas ações">
                {ultimas.length ? <ul className="divide-y divide-line">{ultimas.map((a) => <LinhaAcao key={a.id} a={a} />)}</ul> : <Vazio>Nenhuma ação encerrada ainda.</Vazio>}
              </Cartao>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
