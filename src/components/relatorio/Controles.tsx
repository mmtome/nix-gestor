"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AtSign, Loader2, Plus } from "lucide-react";
import {
  contasDaConexaoInstagram,
  criarRelatorio,
  desconectarInstagram,
  trocarContaInstagram,
} from "@/actions/relatorio";
import { MESES } from "@/lib/relatorio";

/* --------------------------------------------------------- novo relatório */

export function NovoRelatorio({
  projectId,
  ocupados,
  contaConectada,
}: {
  projectId: string;
  /** "ano-mes" dos relatórios que já existem, para não oferecer duplicata. */
  ocupados: string[];
  /** Com conta conectada, o relatório já abre puxando tudo da API. */
  contaConectada: boolean;
}) {
  const router = useRouter();
  const hoje = new Date();
  // O relatório fecha o mês anterior — é esse o padrão do fluxo da agência.
  const anterior = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);

  const [ano, setAno] = useState(anterior.getFullYear());
  const [mes, setMes] = useState(anterior.getMonth() + 1);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, iniciar] = useTransition();

  const jaExiste = ocupados.includes(`${ano}-${mes}`);
  const anos = [hoje.getFullYear() + 1, hoje.getFullYear(), hoje.getFullYear() - 1];

  function criar() {
    setErro(null);
    iniciar(async () => {
      const r = await criarRelatorio(projectId, ano, mes);
      if (!r.ok) {
        setErro(r.erro ?? "Não foi possível criar.");
        return;
      }
      const gerar = contaConectada && !r.jaExistia ? "?gerar=1" : "";
      router.push(`/projects/${projectId}/relatorio/${r.id}${gerar}`);
    });
  }

  return (
    <div className="card p-5">
      <h2 className="text-[13px] font-semibold tracking-tight">Novo relatório</h2>
      <p className="mt-0.5 text-[11.5px] text-muted">
        {contaConectada
          ? "Escolha o mês: o relatório abre no modelo da agência já com os números da Meta, os meses anteriores do ano para o comparativo e um rascunho da conclusão."
          : "Um relatório por mês. Sem conta conectada, ele nasce vazio para preencher à mão."}
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="min-w-0">
          <span className="mb-1 block text-[11px] font-medium text-dim">Mês</span>
          <select className="field w-40" value={mes} onChange={(e) => setMes(Number(e.target.value))}>
            {MESES.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-0">
          <span className="mb-1 block text-[11px] font-medium text-dim">Ano</span>
          <select className="field w-28" value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {anos.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>

        <button onClick={criar} disabled={criando || jaExiste} className="btn-primary py-2">
          {criando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          {contaConectada ? "Gerar relatório" : "Criar"}
        </button>
      </div>

      {jaExiste && (
        <p className="mt-2 text-[11.5px] text-warn">
          Já existe relatório de {MESES[mes - 1]} de {ano} — abra pela lista ao lado.
        </p>
      )}
      {erro && <p className="mt-2 text-[11.5px] text-accent">{erro}</p>}
    </div>
  );
}

/* ------------------------------------------------------- conta do Instagram */

export type RetornoConexao = {
  ig?: string;
  conta?: string;
  motivo?: string;
  outras?: string;
  trocou?: string;
};

type ContaDaConexao = { id: string; username: string };

export function ContaInstagram({
  projectId,
  inicial,
  retorno,
  relatorios,
}: {
  projectId: string;
  inicial: { username: string; conectada: boolean; conectadoEm: string | null } | null;
  /** O que o /api/instagram/callback mandou de volta na URL. */
  retorno: RetornoConexao;
  /** Relatórios já gerados: numa troca de conta, eles ficam com os números da anterior. */
  relatorios: number;
}) {
  const router = useRouter();
  const [confirmar, setConfirmar] = useState(false);
  const [desligando, iniciar] = useTransition();
  const [escolha, setEscolha] = useState<{ contas: ContaDaConexao[]; atual: string | null; alvo: string } | null>(
    null,
  );
  const [aviso, setAviso] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);
  const [trocando, iniciarTroca] = useTransition();

  const conectada = !!inicial?.conectada;
  const conectar = `/api/instagram/conectar?projeto=${encodeURIComponent(projectId)}`;
  const avisoRelatorios =
    relatorios > 0
      ? ` ${relatorios === 1 ? "O relatório já gerado continua" : `Os ${relatorios} relatórios já gerados continuam`} com os números da conta anterior: exclua e gere de novo.`
      : "";

  function desconectar() {
    iniciar(async () => {
      await desconectarInstagram(projectId);
      setConfirmar(false);
      router.replace(`/projects/${projectId}/relatorio`);
      router.refresh();
    });
  }

  function abrirTroca() {
    setAviso(null);
    iniciarTroca(async () => {
      const r = await contasDaConexaoInstagram(projectId);
      if (!r.ok) return setAviso({ tom: "erro", texto: r.erro });
      if (r.contas.length < 2) {
        return setAviso({
          tom: "erro",
          texto: "Esta conexão só trouxe esta conta. Para outra, use Reconectar e marque a do cliente na tela da Meta.",
        });
      }
      setEscolha({ contas: r.contas, atual: r.atual, alvo: r.atual ?? r.contas[0].id });
    });
  }

  function trocar() {
    if (!escolha) return;
    iniciarTroca(async () => {
      const r = await trocarContaInstagram(projectId, escolha.alvo);
      if (!r.ok) return setAviso({ tom: "erro", texto: r.erro });
      setEscolha(null);
      setAviso({
        tom: "ok",
        texto: `Agora o projeto usa @${r.username}.${r.trocou ? avisoRelatorios : ""}`,
      });
      router.replace(`/projects/${projectId}/relatorio`);
      router.refresh();
    });
  }

  return (
    <div className="card p-5">
      <div className="flex items-start gap-2">
        <AtSign className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[13px] font-semibold tracking-tight">Conta do Instagram</h2>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {conectada
              ? `@${inicial!.username} conectada${
                  inicial!.conectadoEm ? ` em ${inicial!.conectadoEm}` : ""
                } — o botão “Importar da API” aparece dentro do relatório.`
              : "Sem conta conectada. Os relatórios funcionam normalmente no modo manual."}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a href={conectar} className={conectada ? "btn-ghost" : "btn-primary"}>
          {conectada ? "Reconectar" : "Conectar com Instagram"}
        </a>
        {conectada && !escolha && (
          <button onClick={abrirTroca} disabled={trocando} className="btn-ghost">
            {trocando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Trocar conta
          </button>
        )}
        {conectada &&
          (confirmar ? (
            <>
              <button onClick={desconectar} disabled={desligando} className="btn-ghost text-warn">
                {desligando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirmar desconexão
              </button>
              <button onClick={() => setConfirmar(false)} className="btn-ghost">
                Cancelar
              </button>
            </>
          ) : (
            <button onClick={() => setConfirmar(true)} className="btn-ghost">
              Desconectar
            </button>
          ))}
      </div>

      {escolha && (
        <div className="mt-4 rounded-[10px] border border-line p-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-dim">Conta deste projeto</span>
            <select
              className="field"
              value={escolha.alvo}
              onChange={(e) => setEscolha({ ...escolha, alvo: e.target.value })}
            >
              {escolha.contas.map((c) => (
                <option key={c.id} value={c.id}>
                  @{c.username || c.id}
                  {c.id === escolha.atual ? " (atual)" : ""}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-[11px] leading-relaxed text-faint">
            Trocar apaga o Direct e os stories já coletados neste projeto, que são da conta atual.
            {avisoRelatorios}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={trocar}
              disabled={trocando || escolha.alvo === escolha.atual}
              className="btn-primary py-2"
            >
              {trocando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Usar esta conta
            </button>
            <button onClick={() => setEscolha(null)} disabled={trocando} className="btn-ghost">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {aviso && (
        <p className={`mt-3 text-[11.5px] ${aviso.tom === "ok" ? "text-ok" : "text-warn"}`}>{aviso.texto}</p>
      )}

      {retorno.ig === "ok" && !aviso && (
        <p className="mt-3 text-[11.5px] text-ok">
          Conectado como @{retorno.conta}.
          {retorno.trocou && avisoRelatorios}
          {retorno.outras &&
            ` O login também trouxe ${retorno.outras
              .split(",")
              .map((u) => "@" + u)
              .join(", ")}: se a conta deste projeto for outra, use Trocar conta.`}
        </p>
      )}
      {retorno.ig === "erro" && (
        <p className="mt-3 text-[11.5px] text-warn">{retorno.motivo}</p>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-faint">
        {conectada
          ? "Conectada uma vez, a conta serve a toda a equipe: qualquer pessoa do projeto gera os relatórios sem passar pela Meta."
          : "Quem conecta é quem administra o app NIX Gestor na Meta: “Continuar com o Facebook”, escolher o portfólio do cliente e marcar só a conta dele. Precisa de controle total desse portfólio."}
      </p>
    </div>
  );
}
