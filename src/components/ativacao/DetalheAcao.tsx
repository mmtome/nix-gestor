"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CopyPlus,
  ExternalLink,
  History,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  corrigirEscala,
  duplicarAcao,
  escalar,
  excluirAcao,
  excluirLancamento,
  excluirOcorrencia,
  lancar,
  moverAcao,
  mudarSituacao,
  removerDaEscala,
  salvarPublicoReal,
  tratarOcorrencia,
  trocarLink,
} from "@/actions/ativacao";
import {
  CATEGORIAS,
  COMANDOS,
  ETAPAS_FOTO,
  NOME_ETAPA,
  comandosPossiveis,
  decimal,
  diaDe,
  distanciaDoCheckin,
  distanciaPorExtenso,
  faseDaEscala,
  financeiroDaAcao,
  horaDe,
  horario,
  horasEmAcao,
  hojeBR,
  inteiro,
  mostrarDia,
  nomeAceitacao,
  nomeDiaDaSemana,
  pct,
  pontual,
  reais,
  resultadoDe,
  checkinLonge,
  type AcaoTela,
  type Comando,
  type EscalaTela,
  type TipoLancamento,
} from "@/lib/ativacao/regras";
import type { Cadastros } from "@/lib/ativacao/dados";
import { Campo, Cartao, ConfirmarDuasVezes, Erro, Kpi, SeloSituacao, Secao, Vazio } from "./pecas";
import { FormAcao } from "./FormAcao";

export type HistoricoTela = { id: string; quem: string; oque: string; de: string | null; para: string | null; nota: string; em: string };

const quando = (iso: string) => `${mostrarDia(diaDe(iso), true)} ${horaDe(iso)}`;
const BOM = "#6FDCA5";
const RUIM = "#F2856B";

export function DetalheAcao({
  acao: a,
  historico,
  cadastros,
  admin,
  usuarioAtual,
}: {
  acao: AcaoTela;
  historico: HistoricoTela[];
  cadastros: Cadastros;
  admin: boolean;
  usuarioAtual: string;
}) {
  const router = useRouter();
  const [editar, setEditar] = useState(false);
  const [comando, setComando] = useState<Comando | null>(null);
  const [escalando, setEscalando] = useState(false);
  const [corrigindo, setCorrigindo] = useState<EscalaTela | null>(null);
  const [duplicando, setDuplicando] = useState(false);
  const [movendo, setMovendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const comandos = comandosPossiveis(a.situacao, admin);
  const presentes = a.escalas.filter((e) => e.checkin);
  const r = resultadoDe(presentes);
  const f = financeiroDaAcao(a);
  const ultimaNota = historico.find((h) => h.nota && ["Pediu ajuste", "Reprovou", "Cancelou", "Marcou como não realizada"].includes(h.oque));

  const rodar = (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) => {
    setErro(null);
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) setErro(r.erro);
      else router.refresh();
    });
  };

  function executar(c: Comando) {
    if (COMANDOS[c].pedeNota || c === "realizar") setComando(c);
    else rodar(() => mudarSituacao({ id: a.id, comando: c }));
  }

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/ativacao/acoes" className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-text print:hidden">
        <ArrowLeft className="h-3.5 w-3.5" /> Ações
      </Link>

      {/* Cabeçalho */}
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-semibold tracking-tight">{a.titulo}</h2>
            <SeloSituacao acao={a} grande />
            {a.exemplo && <span className="rounded bg-surface2 px-1.5 py-0.5 text-[10.5px] text-muted">exemplo</span>}
          </div>
          <p className="mt-1 text-[13px] text-dim">
            <span className="capitalize">{nomeDiaDaSemana(a.dia)}</span>, {mostrarDia(a.dia)}
            {horario(a.inicio, a.fim) && ` · ${horario(a.inicio, a.fim)}`}
            {a.cidade && ` · ${a.cidade}${a.uf ? `/${a.uf}` : ""}`}
            {a.evento && (
              <>
                {" · "}
                <span className="text-accent">{a.evento.nome}</span>
              </>
            )}
            {a.projeto && (
              <>
                {" · projeto "}
                <Link href={`/projects/${a.projeto.id}/ativacao`} className="text-accent hover:underline">
                  {a.projeto.nome}
                </Link>
              </>
            )}
            {a.marca && ` · ${a.marca.nome}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {comandos.map((c) => (
            <button
              key={c}
              type="button"
              disabled={pendente}
              onClick={() => executar(c)}
              className={["aprovar", "enviar", "realizar"].includes(c) ? "btn-primary" : "btn-ghost"}
            >
              {c === "aprovar" && <Check className="h-4 w-4" />}
              {c === "realizar" && <CheckCircle2 className="h-4 w-4" />}
              {COMANDOS[c].rotulo}
            </button>
          ))}
          <button type="button" onClick={() => setEditar(true)} className="btn-ghost" disabled={!admin && !["rascunho", "ajuste", "pendente"].includes(a.situacao)} title={!admin && !["rascunho", "ajuste", "pendente"].includes(a.situacao) ? "Depois de aprovada, só administradores editam." : undefined}>
            <Pencil className="h-4 w-4" /> Editar
          </button>
          {!["realizada", "nao_realizada", "cancelada", "reprovada"].includes(a.situacao) && (
            <button
              type="button"
              onClick={() => setMovendo(true)}
              className="btn-ghost"
              disabled={!admin && !["rascunho", "ajuste", "pendente"].includes(a.situacao)}
              title={!admin && !["rascunho", "ajuste", "pendente"].includes(a.situacao) ? "Depois de aprovada, só administradores mudam o dia." : "Mudar o dia ou o horário (a equipe vai junto)"}
            >
              <CalendarClock className="h-4 w-4" /> Mover
            </button>
          )}
          <button type="button" onClick={() => setDuplicando(true)} className="btn-ghost" title="Criar uma cópia em outra data">
            <CopyPlus className="h-4 w-4" /> Duplicar
          </button>
          {admin && (
            <ConfirmarDuasVezes
              rotulo={<Trash2 className="h-4 w-4" />}
              confirmar="Excluir a ação e as fotos?"
              disabled={pendente}
              onConfirmar={() =>
                iniciar(async () => {
                  const r = await excluirAcao(a.id);
                  if (r.ok) router.push("/ativacao/acoes");
                  else setErro(r.erro);
                })
              }
            />
          )}
          {pendente && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
        </div>
      </div>

      {erro && (
        <div className="mt-3">
          <Erro>{erro}</Erro>
        </div>
      )}
      {ultimaNota && ["ajuste", "reprovada", "cancelada", "nao_realizada"].includes(a.situacao) && (
        <div className="mt-4 flex gap-2.5 rounded-lg border border-[#6b4a20] bg-[#2a1e10] px-4 py-3 text-[12.5px]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <div>
            <span className="font-semibold text-warn">
              {ultimaNota.oque} · {ultimaNota.quem}, {quando(ultimaNota.em)}
            </span>
            <p className="mt-0.5 text-dim">“{ultimaNota.nota}”</p>
          </div>
        </div>
      )}
      {a.situacao === "pendente" && !admin && (
        <p className="mt-4 rounded-lg border border-line bg-surface px-4 py-3 text-[12.5px] text-dim">
          Aguardando um administrador aprovar. Enquanto isso, dá para editar e escalar a equipe.
        </p>
      )}

      {/* Dados + resultado */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.35fr]">
        <Cartao titulo="Dados da ação">
          <dl className="grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-2 text-[12.5px]">
            <Linha rotulo="Local">{a.local || "—"}</Linha>
            <Linha rotulo="Cidade">{a.cidade ? `${a.cidade}${a.uf ? `/${a.uf}` : ""}` : "—"}</Linha>
            {a.lat !== null && a.lng !== null && (
              <Linha rotulo="Ponto no mapa">
                <a href={`https://www.google.com/maps?q=${a.lat},${a.lng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                  <MapPin className="h-3.5 w-3.5" /> abrir no Google Maps
                </a>
              </Linha>
            )}
            <Linha rotulo="Responsável">{a.responsavel?.nome ?? "—"}</Linha>
            <Linha rotulo="Público estimado">{a.publicoEstimado !== null ? inteiro(a.publicoEstimado) : "—"}</Linha>
            <Linha rotulo="Público real">
              <PublicoReal acao={a} />
            </Linha>
            <Linha rotulo="Meta de abordagens">{a.metaAbordagens !== null ? inteiro(a.metaAbordagens) : "—"}</Linha>
            <Linha rotulo="Investimento previsto">{reais(a.investimento)}</Linha>
            <Linha rotulo="Criada por">{a.criadoPor ?? "—"}</Linha>
          </dl>
          {a.descricao && <p className="mt-3 whitespace-pre-line border-t border-line pt-3 text-[12.5px] leading-relaxed text-dim">{a.descricao}</p>}
        </Cartao>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Kpi
            rotulo="Pessoas abordadas"
            valor={inteiro(r.abordagens)}
            detalhe={a.metaAbordagens ? `${pct((r.abordagens / a.metaAbordagens) * 100, 0)} da meta de ${inteiro(a.metaAbordagens)}` : `${presentes.length} pessoa(s) em campo`}
          />
          <Kpi rotulo="Amostras / brindes" valor={inteiro(r.amostras)} detalhe={r.abordagens ? `${pct((r.amostras / r.abordagens) * 100, 0)} das abordagens` : undefined} />
          <Kpi rotulo="Vendas na ação" valor={`${inteiro(r.vendas)} un.`} detalhe={`conversão ${pct(r.conversao)}`} />
          <Kpi rotulo="Leads / cadastros" valor={inteiro(r.leads)} />
          <Kpi rotulo="Aceitação do público" valor={r.aceitacao !== null ? decimal(r.aceitacao) : "—"} detalhe={r.aceitacao !== null ? `${nomeAceitacao(r.aceitacao)} (1 a 5)` : "a equipe dá a nota no app"} />
          <Kpi
            rotulo="Horas em campo"
            valor={`${decimal(presentes.reduce((s, e) => s + (horasEmAcao(e) ?? 0), 0))} h`}
            detalhe="do check-in ao check-out"
          />
        </div>
      </div>

      {/* Equipe */}
      <Secao
        titulo="Equipe e app de campo"
        subtitulo="Cada pessoa recebe um link próprio: check-in com GPS, as 3 fotos, números e ocorrências. Não precisa de login."
        acao={
          !["cancelada", "reprovada"].includes(a.situacao) && (
            <button type="button" onClick={() => setEscalando(true)} className="btn-ghost print:hidden">
              <UserPlus className="h-4 w-4" /> Escalar equipe
            </button>
          )
        }
      >
        {a.escalas.length === 0 ? (
          <Vazio>Ninguém escalado ainda. Cadastre a equipe em Cadastros e escale aqui.</Vazio>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {a.escalas.map((e) => (
              <CartaoEscala
                key={e.id}
                acao={a}
                e={e}
                whatsapp={cadastros.promotoras.find((p) => p.id === e.promotora.id)?.whatsapp ?? ""}
                admin={admin}
                aoCorrigir={() => setCorrigindo(e)}
                rodar={rodar}
              />
            ))}
          </div>
        )}
        {a.situacao !== "aprovada" && a.situacao !== "realizada" && a.escalas.length > 0 && (
          <p className="mt-2 text-[11.5px] text-faint">O link só abre o check-in depois que a ação for aprovada, no dia dela.</p>
        )}
      </Secao>

      {/* Fotos */}
      <Secao titulo="Fotos" subtitulo="Montagem, ação e encerramento, enviadas pela equipe no app.">
        <Fotos acao={a} rodar={rodar} />
      </Secao>

      {/* Ocorrências */}
      <Ocorrencias acao={a} rodar={rodar} />

      {/* Dinheiro */}
      <Secao titulo="Investimento e retorno" subtitulo="Previsto (aprovado) × gasto real lançado, o retorno e o ROI desta ação.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Kpi rotulo="Investimento previsto" valor={reais(a.investimento, true)} detalhe="aprovado" />
          <Kpi rotulo="Gasto real" valor={reais(f.gasto, true)} detalhe={f.cachesAutomaticos ? `inclui ${reais(f.cachesAutomaticos, true)} de cachês` : "custos lançados"} />
          <Kpi
            rotulo="Variação do orçamento"
            valor={f.variacao === null ? "—" : `${f.variacao > 0 ? "+" : ""}${reais(f.variacao, true)}`}
            cor={f.variacao === null ? undefined : f.variacao > 0 ? RUIM : BOM}
            detalhe={f.variacao === null ? "sem previsto" : f.variacao > 0 ? "acima do previsto" : "dentro do previsto"}
          />
          <Kpi rotulo="Retorno" valor={reais(f.retorno, true)} detalhe="pago pela marca, vendas, mídia…" />
          <Kpi rotulo="Resultado" valor={`${f.resultado > 0 ? "+" : ""}${reais(f.resultado, true)}`} cor={f.resultado >= 0 ? BOM : RUIM} detalhe="retorno − gasto" />
          <Kpi rotulo="ROI" valor={pct(f.roi)} cor={f.roi === null ? undefined : f.roi >= 0 ? BOM : RUIM} detalhe="(retorno − gasto) ÷ gasto" />
        </div>
        <Lancamentos acao={a} rodar={rodar} />
      </Secao>

      {/* Histórico */}
      <Secao titulo="Histórico" subtitulo="Tudo o que aconteceu com esta ação. Não pode ser alterado.">
        <ol className="relative ml-2 border-l border-line pl-5">
          {historico.map((h) => (
            <li key={h.id} className="mb-3.5 last:mb-0">
              <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-graphite bg-faint" />
              <div className="text-[12.5px]">
                <span className="font-medium">{h.quem}</span> <span className="text-dim">· {h.oque}</span>
                {h.de && h.para && (
                  <span className="text-muted">
                    {" "}
                    ({h.de} → {h.para})
                  </span>
                )}
              </div>
              <div className="text-[11px] text-faint">{quando(h.em)}</div>
              {h.nota && <div className="mt-0.5 text-[12px] text-dim">“{h.nota}”</div>}
            </li>
          ))}
          {historico.length === 0 && (
            <li className="text-[12px] text-muted">
              <History className="mr-1 inline h-3.5 w-3.5" /> Sem registros.
            </li>
          )}
        </ol>
      </Secao>

      {editar && (
        <FormAcao
          aberto
          acao={a}
          cadastros={cadastros}
          usuarioAtual={usuarioAtual}
          aoFechar={() => setEditar(false)}
          aoSalvar={() => {
            setEditar(false);
            router.refresh();
          }}
        />
      )}
      {comando && <ModalComando acao={a} comando={comando} aoFechar={() => setComando(null)} aoConcluir={() => (setComando(null), router.refresh())} />}
      {escalando && <ModalEscalar acao={a} cadastros={cadastros} aoFechar={() => setEscalando(false)} aoConcluir={() => (setEscalando(false), router.refresh())} />}
      {corrigindo && <ModalCorrigir e={corrigindo} aoFechar={() => setCorrigindo(null)} aoConcluir={() => (setCorrigindo(null), router.refresh())} />}
      {duplicando && <ModalDuplicar acao={a} aoFechar={() => setDuplicando(false)} />}
      {movendo && <ModalMover acao={a} aoFechar={() => setMovendo(false)} />}
    </div>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted">{rotulo}</dt>
      <dd className="min-w-0 break-words text-text">{children}</dd>
    </>
  );
}

function PublicoReal({ acao: a }: { acao: AcaoTela }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(a.publicoReal?.toString() ?? "");
  const [pendente, iniciar] = useTransition();
  if (!editando) {
    return (
      <span className="inline-flex items-center gap-2">
        {a.publicoReal !== null ? inteiro(a.publicoReal) : "—"}
        <button type="button" onClick={() => setEditando(true)} className="text-faint hover:text-accent print:hidden" title="Corrigir o público real">
          <Pencil className="h-3 w-3" />
        </button>
      </span>
    );
  }
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await salvarPublicoReal({ id: a.id, publicoReal: valor });
          if (r.ok) {
            setEditando(false);
            router.refresh();
          }
        });
      }}
    >
      <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="numeric" className="field w-28 py-1 text-[12.5px]" autoFocus />
      <button type="submit" className="btn-ghost py-1 text-[12px]" disabled={pendente}>
        Salvar
      </button>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Equipe                                                                      */
/* -------------------------------------------------------------------------- */

function CartaoEscala({
  acao,
  e,
  whatsapp: fone,
  admin,
  aoCorrigir,
  rodar,
}: {
  acao: AcaoTela;
  e: EscalaTela;
  whatsapp: string;
  admin: boolean;
  aoCorrigir: () => void;
  rodar: (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const fase = faseDaEscala(e);
  const p = pontual(acao, e);
  const dist = distanciaDoCheckin(acao, e);
  const longe = checkinLonge(acao, e);
  const h = horasEmAcao(e);
  const etapas = new Set(e.fotos.map((f) => f.etapa));
  const link = () => `${window.location.origin}/campo/${e.token}`;
  const corFase = fase === "em_acao" ? "#5EC8E5" : fase === "encerrada" ? BOM : "#A093AB";

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link());
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      window.prompt("Copie o link:", link());
    }
  }

  function whatsapp() {
    // Com DDD e sem o 55, o wa.me precisa do código do país.
    const digitos = fone.replace(/\D/g, "");
    const numero = digitos.length >= 10 && digitos.length <= 11 ? `55${digitos}` : digitos.length >= 12 ? digitos : "";
    const msg = `Oi, ${e.promotora.nome.split(" ")[0]}! Seu link da ação “${acao.titulo}” (${mostrarDia(acao.dia)}${acao.inicio ? `, ${acao.inicio}` : ""}): ${link()}\nNo dia, abra o link para fazer o check-in, tirar as fotos e registrar o público.`;
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }

  return (
    <div className="card p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-semibold">{e.promotora.nome}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-muted">
            <span className="inline-flex items-center gap-1 font-medium" style={{ color: corFase }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: corFase }} />
              {fase === "aguardando" ? "Sem check-in" : fase === "em_acao" ? "Em ação" : "Encerrou"}
            </span>
            {e.cache !== null && <span>cachê {reais(e.cache, true)}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 print:hidden">
          <button type="button" onClick={copiar} className="rounded p-1.5 text-muted hover:bg-surface hover:text-text" title="Copiar o link do app">
            {copiado ? <Check className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}
          </button>
          <button type="button" onClick={whatsapp} className="rounded p-1.5 text-muted hover:bg-surface hover:text-text" title="Mandar o link pelo WhatsApp">
            <MessageCircle className="h-4 w-4" />
          </button>
          <a href={`/campo/${e.token}`} target="_blank" rel="noreferrer" className="rounded p-1.5 text-muted hover:bg-surface hover:text-text" title="Abrir o app como ela vê">
            <ExternalLink className="h-4 w-4" />
          </a>
          <button type="button" onClick={aoCorrigir} className="rounded p-1.5 text-muted hover:bg-surface hover:text-text" title="Corrigir cachê e números">
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
        <div className="text-muted">Check-in</div>
        <div className="text-right tabular-nums">
          {e.checkin ? (
            <span className="inline-flex items-center gap-1">
              {horaDe(e.checkin)}
              {p !== null && (
                <span className="text-[11px]" style={{ color: p ? BOM : RUIM }}>
                  {p ? "no horário" : "atrasada"}
                </span>
              )}
            </span>
          ) : (
            "—"
          )}
        </div>
        {e.checkin && (
          <>
            <div className="text-muted">Localização</div>
            <div className="text-right text-[11.5px]" style={{ color: longe ? RUIM : undefined }}>
              {e.checkinLat === null ? "não liberada" : dist !== null ? `${distanciaPorExtenso(dist)} do ponto` : "registrada"}
            </div>
          </>
        )}
        <div className="text-muted">Check-out</div>
        <div className="text-right tabular-nums">
          {e.checkout ? `${horaDe(e.checkout)}${h !== null ? ` · ${decimal(h)} h` : ""}` : "—"}
        </div>
        <div className="text-muted">Abordagens · vendas</div>
        <div className="text-right tabular-nums">
          {inteiro(e.abordagens)} · {inteiro(e.vendas)}
        </div>
        <div className="text-muted">Fotos</div>
        <div className="flex justify-end gap-1">
          {ETAPAS_FOTO.map((x) => (
            <span
              key={x}
              className={`rounded px-1.5 py-[1px] text-[10.5px] ${etapas.has(x) ? "bg-[#1d3a2c] text-ok" : "bg-surface2 text-faint"}`}
              title={etapas.has(x) ? `${NOME_ETAPA[x]}: enviada` : `${NOME_ETAPA[x]}: falta`}
            >
              {NOME_ETAPA[x]}
            </span>
          ))}
        </div>
      </div>
      {e.observacao && <p className="mt-2 border-t border-line pt-2 text-[12px] text-dim">“{e.observacao}”</p>}
      <div className="mt-2 flex justify-end gap-1 print:hidden">
        <button type="button" onClick={() => rodar(() => trocarLink(e.id))} className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11.5px] text-muted hover:bg-surface hover:text-text" title="O link antigo para de funcionar">
          <RefreshCw className="h-3 w-3" /> Trocar link
        </button>
        {(!e.checkin || admin) && <ConfirmarDuasVezes rotulo={<span className="text-[11.5px]">Tirar da escala</span>} confirmar="Tirar mesmo?" onConfirmar={() => rodar(() => removerDaEscala(e.id))} />}
      </div>
    </div>
  );
}

function ModalEscalar({ acao, cadastros, aoFechar, aoConcluir }: { acao: AcaoTela; cadastros: Cadastros; aoFechar: () => void; aoConcluir: () => void }) {
  const ja = new Set(acao.escalas.map((e) => e.promotora.id));
  const opcoes = cadastros.promotoras.filter((p) => p.ativa && !ja.has(p.id));
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const ordenadas = useMemo(
    () => [...opcoes].sort((x, y) => Number(y.cidade === acao.cidade) - Number(x.cidade === acao.cidade) || x.nome.localeCompare(y.nome, "pt-BR")),
    [opcoes, acao.cidade],
  );
  return (
    <Modal open onClose={aoFechar} title="Escalar equipe">
      {opcoes.length === 0 ? (
        <Vazio>
          Ninguém disponível. Cadastre a equipe em{" "}
          <Link href="/ativacao/cadastros" className="text-accent underline">
            Cadastros
          </Link>
          .
        </Vazio>
      ) : (
        <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
          {ordenadas.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-surface">
                <input
                  type="checkbox"
                  checked={marcadas.has(p.id)}
                  onChange={(e) => {
                    const n = new Set(marcadas);
                    if (e.target.checked) n.add(p.id);
                    else n.delete(p.id);
                    setMarcadas(n);
                  }}
                  className="h-4 w-4 accent-[#8013a8]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px]">{p.nome}</span>
                  <span className="block text-[11.5px] text-muted">
                    {[p.cidade, p.cache !== null ? `cachê ${reais(p.cache, true)}` : null].filter(Boolean).join(" · ") || "—"}
                  </span>
                </span>
                {p.cidade && acao.cidade && p.cidade.toLowerCase() === acao.cidade.toLowerCase() && (
                  <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10.5px] text-accent">mesma cidade</span>
                )}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        <Erro>{erro}</Erro>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Cancelar
        </button>
        <button
          type="button"
          disabled={pendente || marcadas.size === 0}
          className="btn-primary"
          onClick={() =>
            iniciar(async () => {
              const r = await escalar({ acaoId: acao.id, promotoraIds: [...marcadas] });
              if (r.ok) aoConcluir();
              else setErro(r.erro);
            })
          }
        >
          {pendente && <Loader2 className="h-4 w-4 animate-spin" />}
          Escalar {marcadas.size || ""}
        </button>
      </div>
    </Modal>
  );
}

function ModalCorrigir({ e, aoFechar, aoConcluir }: { e: EscalaTela; aoFechar: () => void; aoConcluir: () => void }) {
  const [f, setF] = useState({
    cache: e.cache !== null ? (e.cache / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "",
    abordagens: String(e.abordagens),
    amostras: String(e.amostras),
    vendas: String(e.vendas),
    leads: String(e.leads),
    aceitacao: e.aceitacao?.toString() ?? "",
    observacao: e.observacao,
  });
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const muda = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((v) => ({ ...v, [k]: ev.target.value }));
  return (
    <Modal open onClose={aoFechar} title={`Corrigir · ${e.promotora.nome}`}>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Cachê (R$)" className="col-span-2">
          <input className="field" inputMode="decimal" value={f.cache} onChange={muda("cache")} />
        </Campo>
        <Campo rotulo="Abordagens">
          <input className="field" inputMode="numeric" value={f.abordagens} onChange={muda("abordagens")} />
        </Campo>
        <Campo rotulo="Amostras / brindes">
          <input className="field" inputMode="numeric" value={f.amostras} onChange={muda("amostras")} />
        </Campo>
        <Campo rotulo="Vendas (un.)">
          <input className="field" inputMode="numeric" value={f.vendas} onChange={muda("vendas")} />
        </Campo>
        <Campo rotulo="Leads / cadastros">
          <input className="field" inputMode="numeric" value={f.leads} onChange={muda("leads")} />
        </Campo>
        <Campo rotulo="Aceitação (1 a 5)" className="col-span-2">
          <select className="field" value={f.aceitacao} onChange={muda("aceitacao")}>
            <option value="">Sem nota</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} · {nomeAceitacao(n)}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Observação" className="col-span-2">
          <textarea className="field min-h-[70px]" value={f.observacao} onChange={muda("observacao")} maxLength={2000} />
        </Campo>
      </div>
      <div className="mt-3">
        <Erro>{erro}</Erro>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Cancelar
        </button>
        <button
          type="button"
          disabled={pendente}
          className="btn-primary"
          onClick={() =>
            iniciar(async () => {
              const r = await corrigirEscala({ id: e.id, ...f });
              if (r.ok) aoConcluir();
              else setErro(r.erro);
            })
          }
        >
          {pendente && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
        </button>
      </div>
    </Modal>
  );
}

function ModalComando({ acao, comando, aoFechar, aoConcluir }: { acao: AcaoTela; comando: Comando; aoFechar: () => void; aoConcluir: () => void }) {
  const c = COMANDOS[comando];
  const [nota, setNota] = useState("");
  const [publico, setPublico] = useState(acao.publicoReal?.toString() ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <Modal open onClose={aoFechar} title={c.rotulo}>
      <div className="space-y-3">
        {comando === "realizar" && (
          <Campo rotulo="Público que esteve na ação" dica="Opcional. Dá para corrigir depois.">
            <input className="field" inputMode="numeric" value={publico} onChange={(e) => setPublico(e.target.value)} placeholder={acao.publicoEstimado ? `estimado: ${inteiro(acao.publicoEstimado)}` : ""} autoFocus />
          </Campo>
        )}
        <Campo rotulo={c.pedeNota ? "Motivo *" : "Observação (opcional)"} dica="Fica no histórico da ação.">
          <textarea className="field min-h-[90px]" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} autoFocus={comando !== "realizar"} />
        </Campo>
        <Erro>{erro}</Erro>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Voltar
        </button>
        <button
          type="button"
          disabled={pendente || (c.pedeNota && !nota.trim())}
          className="btn-primary"
          onClick={() =>
            iniciar(async () => {
              const r = await mudarSituacao({ id: acao.id, comando, nota, publicoReal: comando === "realizar" ? publico : null });
              if (r.ok) aoConcluir();
              else setErro(r.erro);
            })
          }
        >
          {pendente && <Loader2 className="h-4 w-4 animate-spin" />} {c.rotulo}
        </button>
      </div>
    </Modal>
  );
}

function ModalMover({ acao, aoFechar }: { acao: AcaoTela; aoFechar: () => void }) {
  const router = useRouter();
  const [dia, setDia] = useState(acao.dia);
  const [inicio, setInicio] = useState(acao.inicio ?? "");
  const [fim, setFim] = useState(acao.fim ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <Modal open onClose={aoFechar} title="Mover ação">
      <p className="mb-3 text-[12.5px] text-dim">
        Muda o dia e o horário. A equipe escalada, os links do app, as fotos e os lançamentos continuam com a ação. Avise a equipe da
        nova data.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Campo rotulo="Novo dia">
          <input type="date" className="field" value={dia} onChange={(e) => setDia(e.target.value)} required />
        </Campo>
        <Campo rotulo="Início">
          <input type="time" className="field" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </Campo>
        <Campo rotulo="Fim">
          <input type="time" className="field" value={fim} onChange={(e) => setFim(e.target.value)} />
        </Campo>
      </div>
      <div className="mt-3">
        <Erro>{erro}</Erro>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Cancelar
        </button>
        <button
          type="button"
          disabled={pendente || !dia}
          className="btn-primary"
          onClick={() =>
            iniciar(async () => {
              const r = await moverAcao({ id: acao.id, dia, inicio: inicio || null, fim: fim || null });
              if (r.ok) {
                aoFechar();
                router.refresh();
              } else setErro(r.erro);
            })
          }
        >
          {pendente && <Loader2 className="h-4 w-4 animate-spin" />} Mover
        </button>
      </div>
    </Modal>
  );
}

function ModalDuplicar({ acao, aoFechar }: { acao: AcaoTela; aoFechar: () => void }) {
  const router = useRouter();
  const [dia, setDia] = useState(hojeBR() > acao.dia ? hojeBR() : acao.dia);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <Modal open onClose={aoFechar} title="Duplicar ação">
      <p className="mb-3 text-[12.5px] text-dim">Cria uma cópia como rascunho, com os mesmos dados. A equipe e os lançamentos não vão juntos.</p>
      <Campo rotulo="Nova data">
        <input type="date" className="field" value={dia} onChange={(e) => setDia(e.target.value)} />
      </Campo>
      <div className="mt-3">
        <Erro>{erro}</Erro>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Cancelar
        </button>
        <button
          type="button"
          disabled={pendente}
          className="btn-primary"
          onClick={() =>
            iniciar(async () => {
              const r = await duplicarAcao({ id: acao.id, dia });
              if (r.ok) router.push(`/ativacao/acoes/${r.id}`);
              else setErro(r.erro);
            })
          }
        >
          {pendente && <Loader2 className="h-4 w-4 animate-spin" />} Duplicar
        </button>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Fotos e ocorrências                                                         */
/* -------------------------------------------------------------------------- */

function Fotos({ acao, rodar }: { acao: AcaoTela; rodar: (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) => void }) {
  const todas = acao.escalas.flatMap((e) => e.fotos.map((f) => ({ ...f, quem: e.promotora.nome })));
  if (!todas.length) return <Vazio>Nenhuma foto ainda. A equipe manda pelo app de campo.</Vazio>;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {ETAPAS_FOTO.map((etapa) => {
        const fotos = todas.filter((f) => f.etapa === etapa);
        return (
          <Cartao key={etapa} titulo={`${NOME_ETAPA[etapa]} · ${fotos.length}`}>
            {fotos.length === 0 ? (
              <p className="flex items-center gap-1.5 text-[12px] text-[#F2856B]">
                <Camera className="h-3.5 w-3.5" /> Falta foto de {NOME_ETAPA[etapa].toLowerCase()}.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {fotos.map((f) => (
                  <figure key={f.id} className="group relative overflow-hidden rounded-md bg-surface">
                    <a href={f.url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.url} alt={`${NOME_ETAPA[etapa]} · ${f.quem}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    </a>
                    <figcaption className="truncate px-1.5 py-1 text-[10.5px] text-muted">
                      {f.quem.split(" ")[0]} · {horaDe(f.em)}
                    </figcaption>
                    <div className="absolute right-1 top-1 rounded bg-ink/80 print:hidden [@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover:block">
                      <ConfirmarDuasVezes
                        rotulo={<Trash2 className="h-3.5 w-3.5" />}
                        confirmar="Apagar?"
                        onConfirmar={() =>
                          rodar(async () => {
                            const r = await fetch(`/api/ativacao/foto/${f.id}`, { method: "DELETE" });
                            return r.ok ? { ok: true as const } : { ok: false as const, erro: "Não consegui apagar a foto." };
                          })
                        }
                      />
                    </div>
                  </figure>
                ))}
              </div>
            )}
          </Cartao>
        );
      })}
    </div>
  );
}

function Ocorrencias({ acao, rodar }: { acao: AcaoTela; rodar: (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) => void }) {
  const todas = acao.escalas.flatMap((e) => e.ocorrencias.map((o) => ({ ...o, quem: e.promotora.nome })));
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  if (!todas.length) return null;
  return (
    <Secao titulo="Ocorrências" subtitulo="Registradas pela equipe no app. Trate cada uma para sair das pendências.">
      <ul className="space-y-2">
        {todas.map((o) => (
          <li key={o.id} className="card flex items-start gap-3 p-3.5">
            <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${o.tratada ? "text-faint" : "text-warn"}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">
                {o.tipo} <span className="font-normal text-muted">· {o.quem}, {quando(o.em)}</span>
              </div>
              {o.texto && <p className="mt-0.5 text-[12.5px] text-dim">“{o.texto}”</p>}
              {o.tratada ? (
                <p className="mt-1 text-[12px] text-ok">
                  <Check className="mr-1 inline h-3.5 w-3.5" />
                  Tratada por {o.tratadaPor}
                  {o.resposta && <span className="text-dim"> · {o.resposta}</span>}
                </p>
              ) : (
                <form
                  className="mt-2 flex flex-wrap gap-2 print:hidden"
                  onSubmit={(e) => {
                    e.preventDefault();
                    rodar(() => tratarOcorrencia({ id: o.id, resposta: respostas[o.id] ?? "" }));
                  }}
                >
                  <input
                    className="field min-w-[12rem] flex-1 py-1.5 text-[12.5px]"
                    placeholder="O que foi feito (opcional)"
                    value={respostas[o.id] ?? ""}
                    onChange={(e) => setRespostas((r) => ({ ...r, [o.id]: e.target.value }))}
                    maxLength={1000}
                  />
                  <button type="submit" className="btn-ghost py-1.5 text-[12px]">
                    <Check className="h-3.5 w-3.5" /> Marcar como tratada
                  </button>
                </form>
              )}
            </div>
            <div className="shrink-0 print:hidden" title="Apagar ocorrência registrada por engano">
              <ConfirmarDuasVezes rotulo={<Trash2 className="h-3.5 w-3.5" />} confirmar="Apagar?" onConfirmar={() => rodar(() => excluirOcorrencia(o.id))} />
            </div>
          </li>
        ))}
      </ul>
    </Secao>
  );
}

/* -------------------------------------------------------------------------- */
/* Lançamentos                                                                 */
/* -------------------------------------------------------------------------- */

function Lancamentos({ acao: a, rodar }: { acao: AcaoTela; rodar: (fn: () => Promise<{ ok: true } | { ok: false; erro: string }>) => void }) {
  const [tipo, setTipo] = useState<TipoLancamento>("custo");
  const [f, setF] = useState({ categoria: "", valor: "", dia: a.dia, documento: "", descricao: "" });
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const caches = a.escalas.filter((e) => e.checkin && e.cache);
  const limpar = () => setF({ categoria: "", valor: "", dia: a.dia, documento: "", descricao: "" });
  const muda = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((v) => ({ ...v, [k]: ev.target.value }));

  return (
    <div className="mt-4">
      {a.lancamentos.length === 0 && caches.length === 0 ? (
        <Vazio>Nenhum custo ou retorno lançado.</Vazio>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-line">
          <table className="w-full min-w-[620px] text-[12.5px]">
            <thead className="bg-surface text-left text-[11.5px] text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Data</th>
                <th className="px-3 py-2 font-medium">Tipo</th>
                <th className="px-3 py-2 font-medium">Categoria</th>
                <th className="px-3 py-2 font-medium">Descrição</th>
                <th className="px-3 py-2 font-medium">Documento</th>
                <th className="px-3 py-2 text-right font-medium">Valor</th>
                <th className="w-10 px-2 py-2 print:hidden" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {caches.map((e) => (
                <tr key={e.id} className="text-dim">
                  <td className="px-3 py-2 tabular-nums">{mostrarDia(a.dia, true)}</td>
                  <td className="px-3 py-2">Custo</td>
                  <td className="px-3 py-2">Equipe de campo</td>
                  <td className="px-3 py-2">Cachê · {e.promotora.nome}</td>
                  <td className="px-3 py-2 text-faint">automático</td>
                  <td className="px-3 py-2 text-right tabular-nums" style={{ color: RUIM }}>
                    −{reais(e.cache)}
                  </td>
                  <td className="print:hidden" />
                </tr>
              ))}
              {a.lancamentos.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 tabular-nums">{mostrarDia(l.dia, true)}</td>
                  <td className="px-3 py-2">{l.tipo === "custo" ? "Custo" : "Retorno"}</td>
                  <td className="px-3 py-2">{l.categoria}</td>
                  <td className="px-3 py-2 text-dim">{l.descricao || "—"}</td>
                  <td className="px-3 py-2 text-dim">{l.documento || "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums" style={{ color: l.tipo === "custo" ? RUIM : BOM }}>
                    {l.tipo === "custo" ? "−" : "+"}
                    {reais(l.valor)}
                  </td>
                  <td className="whitespace-nowrap px-1 text-right print:hidden">
                    <button
                      type="button"
                      className="rounded p-1.5 text-muted transition hover:bg-surface hover:text-text"
                      title="Corrigir lançamento"
                      aria-label="Corrigir lançamento"
                      onClick={() => {
                        setEditando(l.id);
                        setTipo(l.tipo);
                        setF({
                          categoria: l.categoria,
                          valor: (l.valor / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                          dia: l.dia,
                          documento: l.documento,
                          descricao: l.descricao,
                        });
                        setAberto(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <ConfirmarDuasVezes rotulo={<Trash2 className="h-3.5 w-3.5" />} confirmar="Apagar?" onConfirmar={() => rodar(() => excluirLancamento(l.id))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!aberto ? (
        <button
          type="button"
          onClick={() => {
            setEditando(null);
            limpar();
            setAberto(true);
          }}
          className="btn-ghost mt-3 print:hidden"
        >
          <Plus className="h-4 w-4" /> Lançar custo ou retorno
        </button>
      ) : (
        <form
          className="card mt-3 grid grid-cols-1 gap-3 p-4 sm:grid-cols-6 print:hidden"
          onSubmit={(e) => {
            e.preventDefault();
            rodar(async () => {
              const r = await lancar({ id: editando ?? undefined, acaoId: a.id, tipo, ...f });
              if (r.ok) {
                limpar();
                if (editando) {
                  setEditando(null);
                  setAberto(false);
                }
              }
              return r;
            });
          }}
        >
          <Campo rotulo="Tipo" className="sm:col-span-2">
            <select
              className="field"
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value as TipoLancamento);
                setF((v) => ({ ...v, categoria: "" }));
              }}
            >
              <option value="custo">Custo (gasto real)</option>
              <option value="retorno">Retorno</option>
            </select>
          </Campo>
          <Campo rotulo="Categoria" className="sm:col-span-2">
            <select className="field" value={f.categoria} onChange={muda("categoria")} required>
              <option value="">Escolha…</option>
              {CATEGORIAS[tipo].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Valor (R$)" className="sm:col-span-2">
            <input className="field" inputMode="decimal" value={f.valor} onChange={muda("valor")} placeholder="1.500,00" required />
          </Campo>
          <Campo rotulo="Data" className="sm:col-span-2">
            <input type="date" className="field" value={f.dia} onChange={muda("dia")} />
          </Campo>
          <Campo rotulo="Nota ou comprovante" className="sm:col-span-2">
            <input className="field" value={f.documento} onChange={muda("documento")} maxLength={80} placeholder="NF 1234" />
          </Campo>
          <Campo rotulo="Descrição" className="sm:col-span-2">
            <input className="field" value={f.descricao} onChange={muda("descricao")} maxLength={300} />
          </Campo>
          <div className="flex justify-end gap-2 sm:col-span-6">
            <button
              type="button"
              onClick={() => {
                setAberto(false);
                setEditando(null);
              }}
              className="btn-ghost"
            >
              Fechar
            </button>
            <button type="submit" className="btn-primary">
              {editando ? "Salvar correção" : "Lançar"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
