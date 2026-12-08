"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Camera, Check, CheckCircle2, Clock, Loader2, LogIn, LogOut, MapPin, Minus, Plus, Star, Trash2 } from "lucide-react";
import { Symbol } from "@/components/brand/Logo";
import { campoCheckin, campoCheckout, campoOcorrencia, campoPresenca, campoResultado } from "@/actions/campo";
import {
  ETAPAS_FOTO,
  NOME_ETAPA,
  TIPOS_OCORRENCIA,
  horaDe,
  horario,
  mostrarDia,
  nomeAceitacao,
  nomeDiaDaSemana,
  type EscalaTela,
  type EtapaFoto,
} from "@/lib/ativacao/regras";

/* ============================================================================
   App de campo (celular): um passo depois do outro, botões grandes, tudo
   salvo na hora. Sem login: o link é da pessoa.
   ========================================================================== */

type AcaoCampo = {
  titulo: string;
  evento: string | null;
  marca: string | null;
  local: string;
  cidade: string;
  uf: string;
  dia: string;
  inicio: string | null;
  fim: string | null;
  lat: number | null;
  lng: number | null;
  descricao: string;
};

type Numeros = { abordagens: number; amostras: number; vendas: number; leads: number; aceitacao: number | null; observacao: string };

/** "montagem, ação e encerramento" */
const LISTA = new Intl.ListFormat("pt-BR", { type: "conjunction" });

export function AppCampo({
  token,
  escala: e,
  acao: a,
  bloqueioCheckin,
  bloqueioEdicao,
}: {
  token: string;
  escala: EscalaTela;
  acao: AcaoCampo;
  bloqueioCheckin: string | null;
  bloqueioEdicao: string | null;
}) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const [localizando, setLocalizando] = useState(false);
  const primeiro = e.promotora.nome.split(" ")[0];
  const podeEditar = !bloqueioEdicao;

  // Avisa o gestor que o app está aberto (mapa operacional: "online agora").
  useEffect(() => {
    const avisar = () => {
      if (document.visibilityState === "visible") void campoPresenca(token);
    };
    avisar();
    const t = setInterval(avisar, 120_000);
    document.addEventListener("visibilitychange", avisar);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", avisar);
    };
  }, [token]);

  function checkin() {
    setErro(null);
    setAviso(null);
    const mandar = (pos: GeolocationPosition | null) =>
      iniciar(async () => {
        const r = await campoCheckin({
          token,
          lat: pos?.coords.latitude ?? null,
          lng: pos?.coords.longitude ?? null,
          precisao: pos?.coords.accuracy ?? null,
        });
        setLocalizando(false);
        if (!r.ok) setErro(r.erro);
        else {
          if (!pos) setAviso("Check-in feito sem localização. Se puder, libere a localização do navegador nas próximas vezes.");
          router.refresh();
        }
      });
    if (!("geolocation" in navigator)) return mandar(null);
    setLocalizando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => mandar(pos),
      () => mandar(null),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 pb-16 pt-5">
      <header className="flex items-center gap-2.5">
        <Symbol className="h-7 w-7" />
        <div className="leading-tight">
          <div className="text-[15px] font-semibold">Olá, {primeiro}!</div>
          <div className="text-[11.5px] text-muted">App de campo · Agência NIX</div>
        </div>
      </header>

      {/* A ação */}
      <section className="card mt-4 p-4">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">{a.marca ?? a.evento ?? "Ação"}</div>
        <h1 className="mt-0.5 text-[18px] font-semibold leading-snug">{a.titulo}</h1>
        <p className="mt-1 text-[13px] text-dim">
          <span className="capitalize">{nomeDiaDaSemana(a.dia)}</span>, {mostrarDia(a.dia)}
          {horario(a.inicio, a.fim) && ` · ${horario(a.inicio, a.fim)}`}
        </p>
        {(a.local || a.cidade) && (
          <p className="mt-1 text-[13px] text-dim">
            {[a.local, a.cidade && `${a.cidade}${a.uf ? `/${a.uf}` : ""}`].filter(Boolean).join(" · ")}
          </p>
        )}
        {a.lat !== null && a.lng !== null && (
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-accent">
            <MapPin className="h-4 w-4" /> Como chegar
          </a>
        )}
        {a.descricao && (
          <details className="mt-3 rounded-md bg-surface px-3 py-2">
            <summary className="cursor-pointer text-[13px] font-medium">Orientações da ação</summary>
            <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-dim">{a.descricao}</p>
          </details>
        )}
      </section>

      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      {aviso && <Mensagem tipo="aviso">{aviso}</Mensagem>}

      {/* 1. Check-in */}
      <Passo n={1} titulo="Check-in" feito={!!e.checkin}>
        {e.checkin ? (
          <p className="flex items-start gap-2 text-[14px]">
            <CheckCircle2 className="mt-px h-5 w-5 shrink-0 text-ok" />
            <span>
              Feito às <strong>{horaDe(e.checkin)}</strong>
              {e.checkinLat === null && <span className="ml-1.5 text-[12px] text-muted">(sem localização)</span>}
            </span>
          </p>
        ) : bloqueioCheckin ? (
          <p className="flex gap-2 text-[13.5px] text-dim">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-warn" /> {bloqueioCheckin}
          </p>
        ) : (
          <>
            <p className="mb-3 text-[13px] text-dim">Faça quando chegar ao local. O celular vai pedir a sua localização: toque em “Permitir”.</p>
            <button type="button" onClick={checkin} disabled={pendente || localizando} className="btn-primary w-full py-3.5 text-[15px]">
              {pendente || localizando ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogIn className="h-5 w-5" />}
              {localizando ? "Pegando a localização…" : "Cheguei · fazer check-in"}
            </button>
          </>
        )}
      </Passo>

      {e.checkin && (
        <>
          {/* 2. Fotos */}
          <Passo n={2} titulo="Fotos" feito={ETAPAS_FOTO.every((x) => e.fotos.some((f) => f.etapa === x))}>
            <p className="mb-3 text-[13px] text-dim">Tire pelo menos uma de cada: a montagem pronta, a ação acontecendo e o encerramento.</p>
            <div className="space-y-3">
              {ETAPAS_FOTO.map((etapa) => (
                <Etapa key={etapa} token={token} etapa={etapa} fotos={e.fotos.filter((f) => f.etapa === etapa)} podeEditar={podeEditar} aoMudar={() => router.refresh()} />
              ))}
            </div>
          </Passo>

          {/* 3. Números */}
          <Passo n={3} titulo="Números da ação" feito={e.abordagens > 0}>
            <Contadores token={token} inicial={e} podeEditar={podeEditar} />
          </Passo>

          {/* 4. Ocorrências */}
          <Passo n={4} titulo="Aconteceu algum problema?" feito={false} opcional>
            <Ocorrencias token={token} lista={e.ocorrencias} podeEditar={podeEditar} aoMudar={() => router.refresh()} />
          </Passo>

          {/* 5. Check-out */}
          <Passo n={5} titulo="Encerrar" feito={!!e.checkout}>
            {e.checkout ? (
              <p className="flex items-start gap-2 text-[14px]">
                <CheckCircle2 className="mt-px h-5 w-5 shrink-0 text-ok" />
                <span>
                  Turno encerrado às <strong>{horaDe(e.checkout)}</strong>. Obrigado, {primeiro}!
                </span>
              </p>
            ) : (
              <Encerrar
                faltaFoto={ETAPAS_FOTO.filter((x) => !e.fotos.some((f) => f.etapa === x))}
                disabled={pendente || !podeEditar}
                aoEncerrar={() =>
                  iniciar(async () => {
                    setErro(null);
                    const r = await campoCheckout(token);
                    if (r.ok) router.refresh();
                    else setErro(r.erro);
                  })
                }
              />
            )}
          </Passo>
        </>
      )}

      {bloqueioEdicao && e.checkin && <p className="mt-5 text-center text-[12px] text-muted">{bloqueioEdicao}</p>}
    </main>
  );
}

function Mensagem({ tipo, children }: { tipo: "erro" | "aviso"; children: React.ReactNode }) {
  return (
    <div
      className={`mt-4 flex gap-2 rounded-lg border px-3.5 py-3 text-[13px] ${
        tipo === "erro" ? "border-[#6b2530] bg-[#2a1216] text-[#ffb4b4]" : "border-[#6b4a20] bg-[#2a1e10] text-[#ffd79a]"
      }`}
      role="alert"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{children}</span>
    </div>
  );
}

function Passo({ n, titulo, feito, opcional, children }: { n: number; titulo: string; feito: boolean; opcional?: boolean; children: React.ReactNode }) {
  return (
    <section className="card mt-4 p-4">
      <h2 className="mb-3 flex items-center gap-2.5 text-[15px] font-semibold">
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold ${feito ? "bg-ok text-ink" : "bg-surface2 text-dim"}`}
          aria-hidden="true"
        >
          {feito ? <Check className="h-3.5 w-3.5" /> : n}
        </span>
        {titulo}
        {opcional && <span className="text-[11.5px] font-normal text-muted">se precisar</span>}
      </h2>
      {children}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Fotos                                                                       */
/* -------------------------------------------------------------------------- */

async function reduzir(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return (await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85))) ?? file;
  } catch {
    return file;
  }
}

function Etapa({
  token,
  etapa,
  fotos,
  podeEditar,
  aoMudar,
}: {
  token: string;
  etapa: EtapaFoto;
  fotos: EscalaTela["fotos"];
  podeEditar: boolean;
  aoMudar: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(0);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(lista: FileList | null) {
    if (!lista?.length) return;
    setErro(null);
    const arquivos = [...lista];
    setEnviando(arquivos.length);
    for (const file of arquivos) {
      const fd = new FormData();
      fd.append("etapa", etapa);
      fd.append("foto", await reduzir(file), "foto.jpg");
      try {
        const r = await fetch(`/api/campo/${token}/foto`, { method: "POST", body: fd });
        if (!r.ok) {
          const j = (await r.json().catch(() => null)) as { error?: string } | null;
          setErro(j?.error ?? `Não consegui enviar (erro ${r.status}).`);
          break;
        }
      } catch {
        setErro("Sem internet. Tente de novo quando tiver sinal.");
        break;
      }
      setEnviando((n) => n - 1);
    }
    setEnviando(0);
    if (input.current) input.current.value = "";
    aoMudar();
  }

  async function apagar(id: string) {
    const r = await fetch(`/api/campo/${token}/foto/${id}`, { method: "DELETE" });
    if (r.ok) aoMudar();
    else setErro("Não consegui apagar a foto.");
  }

  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[14px] font-medium">
          {fotos.length ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <Camera className="h-4 w-4 text-muted" />}
          {NOME_ETAPA[etapa]}
          {fotos.length > 0 && <span className="text-[12px] font-normal text-muted">{fotos.length} foto(s)</span>}
        </span>
        {podeEditar && (
          <label className={`btn-ghost cursor-pointer py-2 ${enviando ? "pointer-events-none opacity-60" : ""}`}>
            <input ref={input} type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(ev) => enviar(ev.target.files)} />
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            {enviando ? "Enviando…" : fotos.length ? "Mais uma" : "Tirar foto"}
          </label>
        )}
      </div>
      {erro && <p className="mt-2 text-[12px] text-[#ffb4b4]">{erro}</p>}
      {fotos.length > 0 && (
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {fotos.map((f) => (
            <div key={f.id} className="relative overflow-hidden rounded-md bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt={NOME_ETAPA[etapa]} className="aspect-square w-full object-cover" loading="lazy" />
              {podeEditar && (
                <button type="button" onClick={() => apagar(f.id)} className="absolute right-1 top-1 rounded-full bg-ink/80 p-1.5 text-dim" aria-label="Apagar foto">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Números (salvos sozinhos)                                                   */
/* -------------------------------------------------------------------------- */

const CONTADORES: { chave: "abordagens" | "amostras" | "vendas" | "leads"; rotulo: string; dica: string }[] = [
  { chave: "abordagens", rotulo: "Pessoas abordadas", dica: "Quem você parou e conversou." },
  { chave: "amostras", rotulo: "Amostras / brindes", dica: "Degustações, copos, brindes entregues." },
  { chave: "vendas", rotulo: "Vendas (unidades)", dica: "Produtos vendidos durante a ação." },
  { chave: "leads", rotulo: "Cadastros / leads", dica: "Contatos, QR codes lidos, inscrições." },
];

function Contadores({ token, inicial, podeEditar }: { token: string; inicial: Numeros; podeEditar: boolean }) {
  const [n, setN] = useState<Numeros>({
    abordagens: inicial.abordagens,
    amostras: inicial.amostras,
    vendas: inicial.vendas,
    leads: inicial.leads,
    aceitacao: inicial.aceitacao,
    observacao: inicial.observacao,
  });
  const [estado, setEstado] = useState<"salvo" | "salvando" | "mudou" | "erro">("salvo");
  const [erro, setErro] = useState<string | null>(null);
  const primeira = useRef(true);

  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    setEstado("mudou");
    const t = setTimeout(async () => {
      setEstado("salvando");
      const r = await campoResultado({ token, ...n });
      if (r.ok) {
        setEstado("salvo");
        setErro(null);
      } else {
        setEstado("erro");
        setErro(r.erro);
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [n, token]);

  const soma = (k: (typeof CONTADORES)[number]["chave"], d: number) => setN((v) => ({ ...v, [k]: Math.max(0, v[k] + d) }));

  return (
    <div>
      <div className="space-y-3">
        {CONTADORES.map((c) => (
          <div key={c.chave} className="rounded-lg border border-line p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[14px] font-medium">{c.rotulo}</span>
              <span className="text-[11px] text-faint">{c.dica}</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button type="button" disabled={!podeEditar} onClick={() => soma(c.chave, -1)} className="btn-ghost h-11 w-11 shrink-0 p-0" aria-label={`Menos 1 em ${c.rotulo}`}>
                <Minus className="h-4 w-4" />
              </button>
              <input
                inputMode="numeric"
                disabled={!podeEditar}
                value={String(n[c.chave])}
                onChange={(ev) => {
                  const v = Number(ev.target.value.replace(/\D/g, "") || "0");
                  setN((x) => ({ ...x, [c.chave]: Math.min(1_000_000, v) }));
                }}
                className="field h-11 min-w-0 flex-1 text-center text-[18px] font-semibold tabular-nums"
                aria-label={c.rotulo}
              />
              <button type="button" disabled={!podeEditar} onClick={() => soma(c.chave, 1)} className="btn-primary h-11 w-11 shrink-0 p-0" aria-label={`Mais 1 em ${c.rotulo}`}>
                <Plus className="h-4 w-4" />
              </button>
              <button type="button" disabled={!podeEditar} onClick={() => soma(c.chave, 10)} className="btn-ghost h-11 shrink-0 px-2.5 text-[13px]" aria-label={`Mais 10 em ${c.rotulo}`}>
                +10
              </button>
            </div>
          </div>
        ))}

        <div className="rounded-lg border border-line p-3">
          <div className="text-[14px] font-medium">Como o público recebeu?</div>
          <div className="mt-2 flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((k) => (
              <button
                key={k}
                type="button"
                disabled={!podeEditar}
                onClick={() => setN((v) => ({ ...v, aceitacao: v.aceitacao === k ? null : k }))}
                className="rounded-md p-1.5"
                aria-label={`${k} de 5`}
              >
                <Star className={`h-8 w-8 ${n.aceitacao !== null && k <= n.aceitacao ? "fill-warn text-warn" : "text-faint"}`} />
              </button>
            ))}
            <span className="ml-1 text-[13px] text-dim">{nomeAceitacao(n.aceitacao) === "—" ? "" : nomeAceitacao(n.aceitacao)}</span>
          </div>
        </div>

        <label className="block">
          <span className="mb-1 block text-[14px] font-medium">Observações</span>
          <textarea
            disabled={!podeEditar}
            value={n.observacao}
            onChange={(ev) => setN((v) => ({ ...v, observacao: ev.target.value.slice(0, 2000) }))}
            className="field min-h-[80px] text-[14px]"
            placeholder="O que o público comentou, horário de pico, o que faltou…"
          />
        </label>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-muted" aria-live="polite">
        {estado === "salvo" && (
          <>
            <Check className="h-3.5 w-3.5 text-ok" /> Salvo
          </>
        )}
        {estado === "salvando" && (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Salvando…
          </>
        )}
        {estado === "mudou" && "Salvando em instantes…"}
        {estado === "erro" && <span className="text-[#ffb4b4]">{erro ?? "Não salvou. Confira a internet."}</span>}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Ocorrências e encerramento                                                  */
/* -------------------------------------------------------------------------- */

function Ocorrencias({ token, lista, podeEditar, aoMudar }: { token: string; lista: EscalaTela["ocorrencias"]; podeEditar: boolean; aoMudar: () => void }) {
  const [tipo, setTipo] = useState("");
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div>
      {lista.length > 0 && (
        <ul className="mb-3 space-y-1.5">
          {lista.map((o) => (
            <li key={o.id} className="rounded-md bg-surface px-3 py-2 text-[13px]">
              <span className="font-medium">{o.tipo}</span> <span className="text-muted">· {horaDe(o.em)}</span>
              {o.texto && <div className="text-dim">{o.texto}</div>}
              {o.tratada && <div className="text-[12px] text-ok">Visto pela equipe{o.resposta ? `: ${o.resposta}` : ""}</div>}
            </li>
          ))}
        </ul>
      )}
      {podeEditar && (
        <form
          className="space-y-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            setErro(null);
            iniciar(async () => {
              const r = await campoOcorrencia({ token, tipo, texto });
              if (r.ok) {
                setTipo("");
                setTexto("");
                aoMudar();
              } else setErro(r.erro);
            });
          }}
        >
          <select className="field py-2.5 text-[14px]" value={tipo} onChange={(ev) => setTipo(ev.target.value)}>
            <option value="">Escolha o que aconteceu…</option>
            {TIPOS_OCORRENCIA.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          {tipo && (
            <>
              <textarea className="field min-h-[70px] text-[14px]" value={texto} onChange={(ev) => setTexto(ev.target.value)} maxLength={1000} placeholder="Conte rapidinho o que houve." />
              <button type="submit" disabled={pendente} className="btn-ghost w-full py-2.5">
                {pendente ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertTriangle className="h-4 w-4" />} Registrar ocorrência
              </button>
            </>
          )}
          {erro && <p className="text-[12px] text-[#ffb4b4]">{erro}</p>}
        </form>
      )}
    </div>
  );
}

function Encerrar({ faltaFoto, disabled, aoEncerrar }: { faltaFoto: EtapaFoto[]; disabled: boolean; aoEncerrar: () => void }) {
  const [armado, setArmado] = useState(false);
  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 5000);
    return () => clearTimeout(t);
  }, [armado]);
  return (
    <div>
      {faltaFoto.length > 0 && (
        <p className="mb-3 flex gap-2 text-[13px] text-warn">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Falta foto de {LISTA.format(faltaFoto.map((x) => NOME_ETAPA[x].toLowerCase()))}.
        </p>
      )}
      <p className="mb-3 text-[13px] text-dim">Faça quando a ação terminar e tudo estiver desmontado.</p>
      <button
        type="button"
        disabled={disabled}
        onClick={() => (armado ? (setArmado(false), aoEncerrar()) : setArmado(true))}
        className={`w-full rounded-md py-3.5 text-[15px] font-semibold transition disabled:opacity-50 ${armado ? "bg-[#5a1a22] text-[#ffd0d0]" : "btn-ghost"}`}
      >
        <span className="inline-flex items-center gap-2">
          <LogOut className="h-5 w-5" /> {armado ? "Toque de novo para encerrar" : "Encerrar o turno (check-out)"}
        </span>
      </button>
    </div>
  );
}
