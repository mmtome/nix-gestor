"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type * as Leaflet from "leaflet";
import { ChevronLeft, ChevronRight, Loader2, MapPin, RefreshCw, Wifi } from "lucide-react";
import { horaDe, inteiro, mostrarDia, nomeDiaDaSemana, somarDias, distanciaPorExtenso } from "@/lib/ativacao/regras";
import { ESTADOS_MAPA, type DadosMapa, type EstadoMapa, type Filtros, type PontoMapa } from "@/lib/ativacao/visoes";
import { BarraFiltros, BotaoPlanilha, Kpi, Vazio, baixarCsv, type OpcoesFiltro } from "./pecas";

/** Centro do Triângulo Mineiro, quando ainda não há nenhum ponto. */
const CENTRO: [number, number] = [-19.3, -48.1];
const FASE = {
  em_acao: { nome: "Em ação", cor: "#2FA08C" },
  atrasada: { nome: "Atrasada", cor: "#E0600A" },
  aguardando: { nome: "Aguardando", cor: "#B06BDB" },
  encerrada: { nome: "Encerrou", cor: "#6FDCA5" },
} as const;

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function popupDe(p: PontoMapa): string {
  const est = ESTADOS_MAPA[p.estado];
  const equipe = p.equipe.length
    ? p.equipe
        .map(
          (e) =>
            `<li style="margin:2px 0"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${FASE[e.fase].cor};margin-right:6px"></span>${esc(e.nome)} — ${esc(e.texto)}${
              e.checkin?.longe ? ` <b style="color:#b4470a">(check-in a ${esc(distanciaPorExtenso(e.checkin.distancia ?? 0))})</b>` : ""
            }</li>`,
        )
        .join("")
    : "<li>Ninguém escalado.</li>";
  return `<div style="font:12.5px/1.45 Poppins,system-ui,sans-serif;color:#15101A;min-width:220px">
<div style="font-weight:700;font-size:13.5px">${esc(p.titulo)}</div>
<div style="color:#5b5163">${esc([p.local, p.cidade].filter(Boolean).join(" · "))}</div>
<div style="color:#5b5163">${esc(p.horario)}${p.marca ? ` · ${esc(p.marca)}` : ""}</div>
<div style="margin-top:4px;font-weight:600;color:${est.cor === "#A39BAA" ? "#5b5163" : "#15101A"}">${est.nome}${p.aproximado ? " · posição aproximada pelo check-in" : ""}</div>
<ul style="margin:6px 0 0;padding:0;list-style:none">${equipe}</ul>
${p.abordagens ? `<div style="margin-top:4px;color:#5b5163">${inteiro(p.abordagens)} abordagens · ${inteiro(p.vendas)} vendas</div>` : ""}
<a href="/ativacao/acoes/${encodeURIComponent(p.id)}" style="display:inline-block;margin-top:6px;color:#8013A8;font-weight:600">Abrir a ação →</a>
</div>`;
}

export function MapaOperacional({ d, hoje, filtros, opcoes }: { d: DadosMapa; hoje: string; filtros: Filtros; opcoes: OpcoesFiltro }) {
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const [pendente, iniciar] = useTransition();
  const [estado, setEstado] = useState<EstadoMapa | "">("");
  const caixa = useRef<HTMLDivElement>(null);
  const mapa = useRef<{ L: typeof Leaflet; mapa: Leaflet.Map; camada: Leaflet.LayerGroup; marcas: Map<string, Leaflet.CircleMarker>; ids: string } | null>(null);
  const [pronto, setPronto] = useState(false);
  const ehHoje = d.dia === hoje;

  const visiveis = useMemo(() => d.pontos.filter((p) => !estado || p.estado === estado), [d.pontos, estado]);
  const comPosicao = useMemo(() => visiveis.filter((p) => p.lat !== null && p.lng !== null), [visiveis]);
  const semPosicao = visiveis.filter((p) => p.lat === null || p.lng === null);

  function irPara(dia: string) {
    const q = new URLSearchParams(busca.toString());
    if (dia === hoje) q.delete("dia");
    else q.set("dia", dia);
    iniciar(() => router.push(`${pathname}?${q.toString()}`));
  }

  // Cria o mapa uma vez.
  useEffect(() => {
    let cancelado = false;
    let criado: Leaflet.Map | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelado || !caixa.current) return;
      criado = L.map(caixa.current, { zoomControl: true, scrollWheelZoom: true }).setView(CENTRO, 8);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(criado);
      mapa.current = { L, mapa: criado, camada: L.layerGroup().addTo(criado), marcas: new Map(), ids: "" };
      setPronto(true);
    })();
    return () => {
      cancelado = true;
      criado?.remove();
      mapa.current = null;
    };
  }, []);

  // Redesenha os pontos quando os dados ou o filtro mudam.
  useEffect(() => {
    const m = mapa.current;
    if (!pronto || !m) return;
    const { L, camada } = m;
    camada.clearLayers();
    m.marcas.clear();
    for (const p of comPosicao) {
      const centro: [number, number] = [p.lat!, p.lng!];
      for (const e of p.equipe) {
        if (!e.checkin) continue;
        const pos: [number, number] = [e.checkin.lat, e.checkin.lng];
        if (e.checkin.longe) L.polyline([centro, pos], { color: "#E0600A", weight: 2, dashArray: "4 4", opacity: 0.9 }).addTo(camada);
        L.circleMarker(pos, { radius: 4, color: "#15101A", weight: 1, fillColor: e.checkin.longe ? "#E0600A" : FASE[e.fase].cor, fillOpacity: 1 })
          .bindTooltip(`${esc(e.nome)} · check-in${e.checkin.longe ? ` a ${esc(distanciaPorExtenso(e.checkin.distancia ?? 0))} do local` : ""}`)
          .addTo(camada);
      }
      const marca = L.circleMarker(centro, {
        radius: 10,
        color: "#15101A",
        weight: 2,
        fillColor: ESTADOS_MAPA[p.estado].cor,
        fillOpacity: 1,
        dashArray: p.aproximado ? "3 3" : undefined,
      })
        .bindTooltip(`${esc(p.titulo)} · ${ESTADOS_MAPA[p.estado].nome}`)
        .bindPopup(popupDe(p), { maxWidth: 320 })
        .addTo(camada);
      m.marcas.set(p.id, marca);
    }
    // Enquadra só quando o conjunto de pontos muda (a atualização automática não mexe no zoom).
    const ids = comPosicao.map((p) => p.id).sort().join(",");
    if (ids !== m.ids) {
      m.ids = ids;
      const todos: [number, number][] = comPosicao.flatMap((p) => [[p.lat!, p.lng!] as [number, number], ...p.equipe.filter((e) => e.checkin).map((e) => [e.checkin!.lat, e.checkin!.lng] as [number, number])]);
      if (todos.length === 1) m.mapa.setView(todos[0], 15);
      else if (todos.length) m.mapa.fitBounds(L.latLngBounds(todos), { padding: [36, 36], maxZoom: 15 });
      else m.mapa.setView(CENTRO, 8);
    }
  }, [pronto, comPosicao]);

  // Hoje, atualiza sozinho a cada minuto (só com a aba visível).
  useEffect(() => {
    if (!ehHoje) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => clearInterval(t);
  }, [ehHoje, router]);

  function focar(id: string) {
    const m = mapa.current;
    const marca = m?.marcas.get(id);
    if (!m || !marca) return;
    m.mapa.flyTo(marca.getLatLng(), Math.max(m.mapa.getZoom(), 15), { duration: 0.6 });
    marca.openPopup();
    caixa.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function planilha() {
    baixarCsv(
      `mapa-operacional-${d.dia}`,
      ["Ação", "Local", "Cidade", "Horário", "Situação no dia", "Pessoa", "Como está", "Distância do check-in ao ponto", "App aberto (últimos 5 min)"],
      d.pontos.flatMap((p) =>
        (p.equipe.length ? p.equipe : [null]).map((e) => [
          p.titulo,
          p.local,
          p.cidade,
          p.horario,
          ESTADOS_MAPA[p.estado].nome,
          e?.nome ?? "",
          e?.texto ?? "Ninguém escalado",
          e?.checkin?.distancia !== undefined && e?.checkin?.distancia !== null ? distanciaPorExtenso(e.checkin.distancia) : "",
          e ? (e.online ? "sim" : "não") : "",
        ]),
      ),
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost px-2" onClick={() => irPara(somarDias(d.dia, -1))} aria-label="Dia anterior">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input type="date" className="field w-[10rem] py-1.5 text-[12.5px]" value={d.dia} onChange={(e) => e.target.value && irPara(e.target.value)} aria-label="Dia" />
          <button type="button" className="btn-ghost px-2" onClick={() => irPara(somarDias(d.dia, 1))} aria-label="Próximo dia">
            <ChevronRight className="h-4 w-4" />
          </button>
          {!ehHoje && (
            <button type="button" className="btn-ghost py-1.5 text-[12px]" onClick={() => irPara(hoje)}>
              Hoje
            </button>
          )}
          <span className="text-[12.5px] text-dim">
            {ehHoje ? "Hoje" : nomeDiaDaSemana(d.dia)}, {mostrarDia(d.dia)}
            {ehHoje && <> · atualizado às {horaDe(d.agora)}</>}
          </span>
          {pendente && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
        </div>
        <div className="flex gap-2">
          {ehHoje && (
            <button type="button" className="btn-ghost" onClick={() => iniciar(() => router.refresh())}>
              <RefreshCw className="h-4 w-4" /> Atualizar
            </button>
          )}
          <BotaoPlanilha onClick={planilha} />
        </div>
      </div>
      <div className="mt-3">
        <BarraFiltros opcoes={opcoes} filtros={filtros}>
          <select className="field w-auto py-1.5 text-[12.5px]" value={estado} onChange={(e) => setEstado(e.target.value as EstadoMapa | "")} aria-label="Situação no dia">
            <option value="">Todas as situações</option>
            {(Object.keys(ESTADOS_MAPA) as EstadoMapa[]).map((k) => (
              <option key={k} value={k}>
                {ESTADOS_MAPA[k].nome}
              </option>
            ))}
          </select>
        </BarraFiltros>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi rotulo="Equipe em ação agora" valor={inteiro(d.emCampo)} cor="#2FA08C" detalhe="check-in feito, sem check-out" />
        <Kpi rotulo="Ações em andamento" valor={inteiro(d.andamento)} detalhe={`de ${d.programadas} programada(s) no dia`} />
        <Kpi rotulo="Concluídas" valor={inteiro(d.concluidas)} cor="#6FDCA5" />
        <Kpi rotulo="Atrasadas" valor={inteiro(d.atrasadas)} cor={d.atrasadas ? "#F2856B" : undefined} detalhe="sem check-in 60 min depois do início" />
        <Kpi rotulo="App aberto" valor={inteiro(d.online)} detalhe="nos últimos 5 minutos" />
        <Kpi rotulo="Check-in longe" valor={inteiro(d.longe)} cor={d.longe ? "#F2856B" : undefined} detalhe="mais de 300 m do ponto" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <div>
          <div ref={caixa} className="h-[520px] overflow-hidden rounded-[10px] border border-line bg-surface" aria-label="Mapa das ações do dia" />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted">
            {(Object.keys(ESTADOS_MAPA) as EstadoMapa[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-[#15101A]" style={{ background: ESTADOS_MAPA[k].cor }} />
                {ESTADOS_MAPA[k].nome}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: "#E0600A" }} /> Check-in longe do ponto (linha tracejada)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-text" /> Sem ponto cadastrado: posição pelo check-in
            </span>
          </div>
          {semPosicao.length > 0 && (
            <div className="mt-4 rounded-[10px] border border-line p-3">
              <p className="text-[12.5px] font-semibold">Sem posição no mapa ({semPosicao.length})</p>
              <p className="text-[11.5px] text-muted">Cadastre o ponto no mapa na ação (Editar › Ponto no mapa) para ela aparecer aqui.</p>
              <ul className="mt-2 space-y-1 text-[12.5px]">
                {semPosicao.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: ESTADOS_MAPA[p.estado].cor }} />
                    <Link href={`/ativacao/acoes/${p.id}`} className="font-medium hover:text-accent">
                      {p.titulo}
                    </Link>
                    <span className="text-muted">
                      {p.horario} · {ESTADOS_MAPA[p.estado].nome}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <aside className="card flex max-h-[600px] flex-col overflow-hidden p-0">
          <div className="border-b border-line px-4 py-3">
            <p className="text-[13px] font-semibold">Equipe {ehHoje ? "agora" : "no dia"}</p>
            <p className="text-[11.5px] text-muted">
              {d.emCampo} em ação · {d.online} com o app aberto
            </p>
          </div>
          {d.equipe.length ? (
            <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
              {d.equipe.map((e) => (
                <li key={e.escalaId}>
                  <button type="button" onClick={() => focar(e.acaoId)} className="w-full px-4 py-2.5 text-left transition hover:bg-surface">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: FASE[e.fase].cor }} />
                      <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{e.nome}</span>
                      {e.online && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] text-ok" title="App aberto nos últimos 5 minutos">
                          <Wifi className="h-3 w-3" /> online
                        </span>
                      )}
                      <span className="rounded-full px-1.5 py-px text-[10.5px] font-semibold" style={{ color: FASE[e.fase].cor, background: `${FASE[e.fase].cor}1f` }}>
                        {FASE[e.fase].nome}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate pl-4 text-[11.5px] text-muted">
                      {e.acaoTitulo} · {e.texto}
                    </p>
                    {e.checkin?.longe && (
                      <p className="mt-0.5 flex items-center gap-1 pl-4 text-[11.5px] text-[#F2856B]">
                        <MapPin className="h-3 w-3" /> check-in a {distanciaPorExtenso(e.checkin.distancia ?? 0)} do ponto
                      </p>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4">
              <Vazio>Ninguém escalado {ehHoje ? "hoje" : "neste dia"}.</Vazio>
            </div>
          )}
        </aside>
      </div>
      {!d.pontos.length && (
        <div className="mt-4">
          <Vazio>
            Nenhuma ação aprovada para {ehHoje ? "hoje" : mostrarDia(d.dia)}. Veja a{" "}
            <Link href="/ativacao/agenda" className="text-accent underline">
              agenda
            </Link>
            .
          </Vazio>
        </div>
      )}
    </div>
  );
}
