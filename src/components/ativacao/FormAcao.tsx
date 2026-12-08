"use client";

import { useState, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { salvarAcao } from "@/actions/ativacao";
import { hojeBR, type AcaoTela } from "@/lib/ativacao/regras";
import type { Cadastros } from "@/lib/ativacao/dados";
import { Campo, Erro } from "./pecas";

/* Nova ação / editar ação. Salva como rascunho ou já envia para aprovação. */

const centavosParaTexto = (c: number | null) => (c === null ? "" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }));

export function FormAcao({
  aberto,
  aoFechar,
  aoSalvar,
  cadastros,
  acao,
  diaInicial,
  eventoInicial,
  usuarioAtual,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoSalvar: (id: string) => void;
  cadastros: Pick<Cadastros, "eventos" | "marcas" | "usuarios" | "projetos">;
  acao?: AcaoTela | null;
  diaInicial?: string;
  eventoInicial?: string;
  usuarioAtual?: string;
}) {
  const [f, setF] = useState(() => ({
    titulo: acao?.titulo ?? "",
    eventoId: acao?.evento?.id ?? eventoInicial ?? "",
    marcaId: acao?.marca?.id ?? "",
    local: acao?.local ?? "",
    cidade: acao?.cidade ?? cadastros.eventos.find((e) => e.id === eventoInicial)?.cidade ?? "",
    uf: acao?.uf ?? cadastros.eventos.find((e) => e.id === eventoInicial)?.uf ?? "MG",
    dia: acao?.dia ?? diaInicial ?? hojeBR(),
    inicio: acao?.inicio ?? "",
    fim: acao?.fim ?? "",
    coordenadas: acao?.lat !== null && acao?.lat !== undefined && acao.lng !== null ? `${acao.lat}, ${acao.lng}` : "",
    publicoEstimado: acao?.publicoEstimado?.toString() ?? "",
    metaAbordagens: acao?.metaAbordagens?.toString() ?? "",
    investimento: centavosParaTexto(acao?.investimento ?? null),
    responsavelId: acao?.responsavel?.id ?? usuarioAtual ?? "",
    descricao: acao?.descricao ?? "",
  }));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const novo = !acao;
  const podeEnviar = novo || acao.situacao === "rascunho" || acao.situacao === "ajuste";
  const muda = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((v) => ({ ...v, [k]: e.target.value }));

  function escolherEvento(id: string) {
    const ev = cadastros.eventos.find((e) => e.id === id);
    setF((v) => ({ ...v, eventoId: id, cidade: v.cidade || ev?.cidade || "", uf: v.uf && v.cidade ? v.uf : ev?.uf || v.uf }));
  }

  function salvar(enviar: boolean) {
    setErro(null);
    iniciar(async () => {
      const r = await salvarAcao({ ...f, id: acao?.id, enviar });
      if (r.ok) aoSalvar(r.id);
      else setErro(r.erro);
    });
  }

  return (
    <Modal open={aberto} onClose={aoFechar} title={novo ? "Nova ação" : "Editar ação"} width="max-w-2xl">
      <form
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          salvar(false);
        }}
      >
        <Campo rotulo="Nome da ação *" className="sm:col-span-6">
          <input className="field" value={f.titulo} onChange={muda("titulo")} placeholder="Ex.: Estande na arena principal" autoFocus maxLength={120} />
        </Campo>
        <Campo
          rotulo="Evento / campanha"
          className="sm:col-span-3"
          dica={(() => {
            const ev = cadastros.eventos.find((e) => e.id === f.eventoId);
            if (!ev) return "Escolha o evento para a ação aparecer no projeto do gestor.";
            const pr = cadastros.projetos.find((x) => x.id === ev.projectId);
            return pr ? `Projeto: ${pr.nome}` : "Este evento ainda não tem projeto (ajuste em Cadastros).";
          })()}
        >
          <select className="field" value={f.eventoId} onChange={(e) => escolherEvento(e.target.value)}>
            <option value="">Sem evento</option>
            {cadastros.eventos.map((e) => {
              const pr = cadastros.projetos.find((x) => x.id === e.projectId);
              return (
                <option key={e.id} value={e.id}>
                  {pr ? `${e.nome} · ${pr.nome}` : e.nome}
                </option>
              );
            })}
          </select>
        </Campo>
        <Campo rotulo="Marca / patrocinador" className="sm:col-span-3">
          <select className="field" value={f.marcaId} onChange={muda("marcaId")}>
            <option value="">Sem marca</option>
            {cadastros.marcas
              .filter((m) => m.ativa || m.id === f.marcaId)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
          </select>
        </Campo>
        <Campo rotulo="Data *" className="sm:col-span-2">
          <input type="date" className="field" value={f.dia} onChange={muda("dia")} required />
        </Campo>
        <Campo rotulo="Início" className="sm:col-span-2">
          <input type="time" className="field" value={f.inicio} onChange={muda("inicio")} />
        </Campo>
        <Campo rotulo="Fim" className="sm:col-span-2">
          <input type="time" className="field" value={f.fim} onChange={muda("fim")} />
        </Campo>
        <Campo rotulo="Local" className="sm:col-span-6">
          <input className="field" value={f.local} onChange={muda("local")} placeholder="Ex.: Parque Fernando Costa — portão 2" maxLength={160} />
        </Campo>
        <Campo rotulo="Cidade" className="sm:col-span-4">
          <input className="field" value={f.cidade} onChange={muda("cidade")} maxLength={80} />
        </Campo>
        <Campo rotulo="UF" className="sm:col-span-2">
          <input className="field uppercase" value={f.uf} onChange={muda("uf")} maxLength={2} />
        </Campo>
        <Campo
          rotulo="Localização do ponto (opcional)"
          dica="No Google Maps, clique com o botão direito no local e copie os números. Com ela, o check-in longe do ponto vira pendência."
          className="sm:col-span-6"
        >
          <input className="field" value={f.coordenadas} onChange={muda("coordenadas")} placeholder="-19.7472, -47.9381" maxLength={60} />
        </Campo>
        <Campo rotulo="Público estimado" className="sm:col-span-2">
          <input inputMode="numeric" className="field" value={f.publicoEstimado} onChange={muda("publicoEstimado")} placeholder="Ex.: 3000" />
        </Campo>
        <Campo rotulo="Meta de abordagens" className="sm:col-span-2">
          <input inputMode="numeric" className="field" value={f.metaAbordagens} onChange={muda("metaAbordagens")} placeholder="Ex.: 400" />
        </Campo>
        <Campo rotulo="Investimento previsto (R$)" className="sm:col-span-2">
          <input inputMode="decimal" className="field" value={f.investimento} onChange={muda("investimento")} placeholder="Ex.: 8.000,00" />
        </Campo>
        <Campo rotulo="Responsável" dica="Quem acompanha a ação na NIX." className="sm:col-span-3">
          <select className="field" value={f.responsavelId} onChange={muda("responsavelId")}>
            <option value="">—</option>
            {cadastros.usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Descrição e orientações para a equipe" className="sm:col-span-6">
          <textarea
            className="field min-h-[90px]"
            value={f.descricao}
            onChange={muda("descricao")}
            maxLength={4000}
            placeholder="O que será feito, materiais, uniforme, roteiro de abordagem… A equipe vê isso no app."
          />
        </Campo>

        <div className="sm:col-span-6">
          <Erro>{erro}</Erro>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-6">
          <button type="button" onClick={aoFechar} className="btn-ghost">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className={podeEnviar ? "btn-ghost" : "btn-primary"}>
            {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
            {podeEnviar ? "Salvar rascunho" : "Salvar"}
          </button>
          {podeEnviar && (
            <button type="button" disabled={salvando} onClick={() => salvar(true)} className="btn-primary">
              <Send className="h-4 w-4" /> Salvar e enviar para aprovação
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
