import "server-only";
import { db } from "@/lib/db";
import { diaDe, hojeBR, inicioDoDia, periodoAnterior, somarDias, type Periodo } from "@/lib/painel";
import { ErroAsana, emParalelo, todasAsana, tokenAsana } from "./api";
import { montarDadosAsana, resumirHistorico, type DadosAsana, type EtapaAsana, type PecaAsana } from "./metricas";

/* ============================================================================
   Aba Asana — busca as peças dos projetos do Asana ligados ao projeto do
   gestor e entrega as métricas prontas.

   Chamadas por abertura (Intercursos, 30 dias: ~300, uns 15 s):
     1. as peças de cada projeto (100 por página), concluídas desde o começo
        do período anterior + as abertas;
     2. as etapas (subtarefas) das peças do período e das abertas recentes,
        uma chamada por peça;
     3. o histórico das peças concluídas no período (prazo remarcado,
        comentários, anexos), uma chamada por peça.
   Cada fase tem hora para acabar; o que não coube vira aviso e a folha sai
   com o resto. Dez minutos de memória por período; "Atualizar" passa por cima.
   ========================================================================== */

const PRAZO_ETAPAS = 40_000;
const PRAZO_HISTORICO = 55_000;
const AO_MESMO_TEMPO = 12;

export type ResultadoAsana =
  | { ok: true; dados: DadosAsana }
  | { ok: false; motivo: string; semToken?: boolean; semProjetos?: boolean };

type TarefaApi = {
  gid: string;
  name: string;
  permalink_url?: string;
  created_at: string;
  created_by?: { name?: string } | null;
  assignee?: { name?: string } | null;
  completed: boolean;
  completed_at: string | null;
  completed_by?: { name?: string } | null;
  due_on: string | null;
  due_at: string | null;
  tags?: { name: string }[];
};

const CAMPOS_PECA =
  "name,permalink_url,created_at,created_by.name,assignee.name,completed,completed_at,completed_by.name,due_on,due_at,tags.name";
const CAMPOS_ETAPA = "name,assignee.name,created_at,completed,completed_at,due_on,due_at";

const CACHE = new Map<string, { em: number; r: ResultadoAsana }>();
const VALIDADE = 10 * 60_000;

export async function montarAsana(
  projectId: string,
  periodo: Periodo,
  { renovar = false }: { renovar?: boolean } = {},
): Promise<ResultadoAsana> {
  const vinculos = await db.asanaProjeto.findMany({ where: { projectId }, orderBy: { nome: "asc" } });
  const chave = `${projectId}|${vinculos.map((v) => v.gid).join(",")}|${periodo.de}|${periodo.ate}`;
  const guardado = CACHE.get(chave);
  if (!renovar && guardado && Date.now() - guardado.em < VALIDADE) return guardado.r;

  const token = await tokenAsana();
  if (!token) return { ok: false, semToken: true, motivo: "O Asana ainda não foi conectado." };
  if (!vinculos.length) return { ok: false, semProjetos: true, motivo: "Nenhum projeto do Asana ligado a este projeto." };

  let r: ResultadoAsana;
  try {
    r = await montar(token, vinculos, periodo);
  } catch (e) {
    r = { ok: false, motivo: e instanceof Error ? e.message : "Erro ao ler o Asana." };
  }
  if (r.ok) {
    CACHE.set(chave, { em: Date.now(), r });
    if (CACHE.size > 40) CACHE.delete(CACHE.keys().next().value!);
  }
  return r;
}

async function montar(token: string, vinculos: { gid: string; nome: string }[], periodo: Periodo): Promise<ResultadoAsana> {
  const t0 = Date.now();
  const hoje = hojeBR();
  const anterior = periodoAnterior(periodo);
  const desde = inicioDoDia(anterior.de).toISOString();
  const avisos: string[] = [];

  /* 1. peças ------------------------------------------------------------- */
  const listas = await Promise.all(
    vinculos.map(async (v) => {
      try {
        const ts = await todasAsana<TarefaApi>(`/projects/${v.gid}/tasks?completed_since=${desde}&opt_fields=${CAMPOS_PECA}`, token);
        return ts.map((t) => ({ t, projeto: v.nome }));
      } catch (e) {
        if (e instanceof ErroAsana && e.status === 401) throw e;
        avisos.push(`Não deu para ler o projeto "${v.nome}" no Asana: ${e instanceof Error ? e.message : "erro"}.`);
        return [];
      }
    }),
  );
  // Uma tarefa pode estar em dois projetos ligados: conta uma vez.
  const porGid = new Map<string, { t: TarefaApi; projeto: string }>();
  for (const x of listas.flat()) if (!porGid.has(x.t.gid)) porGid.set(x.t.gid, x);
  const tarefas = [...porGid.values()];

  const pecas: PecaAsana[] = tarefas.map(({ t, projeto }) => ({
    gid: t.gid,
    nome: t.name,
    url: t.permalink_url ?? null,
    projeto,
    criadaEm: t.created_at,
    criadaPor: t.created_by?.name ?? null,
    responsavel: t.assignee?.name ?? null,
    concluida: t.completed,
    concluidaEm: t.completed_at,
    concluidaPor: t.completed_by?.name ?? null,
    prazoDia: t.due_on,
    prazoHora: t.due_at,
    etiquetas: (t.tags ?? []).map((x) => x.name.trim()).filter(Boolean),
    etapas: null,
    historico: null,
  }));

  /* 2. etapas ------------------------------------------------------------ */
  const diaConcl = (p: PecaAsana) => (p.concluidaEm ? diaDe(p.concluidaEm) : null);
  const limiteFim = somarDias(periodo.ate, 30);
  const recente = somarDias(hoje, -30);
  const doPeriodo = pecas.filter((p) => p.concluida && diaConcl(p)! >= periodo.de && diaConcl(p)! <= periodo.ate);
  const depois = pecas.filter((p) => p.concluida && diaConcl(p)! > periodo.ate && diaConcl(p)! <= limiteFim);
  const abertasRecentes = pecas.filter(
    (p) => !p.concluida && ((p.prazoDia ?? diaDe(p.criadaEm)) >= recente),
  );
  const paraEtapas = [...doPeriodo, ...abertasRecentes, ...depois];

  const etapas = await emParalelo(paraEtapas, AO_MESMO_TEMPO, t0 + PRAZO_ETAPAS, async (p) => {
    const subs = await todasAsana<TarefaApi>(`/tasks/${p.gid}/subtasks?opt_fields=${CAMPOS_ETAPA}`, token, 3);
    return subs.map(
      (s): EtapaAsana => ({
        gid: s.gid,
        nome: s.name,
        responsavel: s.assignee?.name ?? null,
        criadaEm: s.created_at,
        concluida: s.completed,
        concluidaEm: s.completed_at,
        prazoDia: s.due_on,
        prazoHora: s.due_at,
      }),
    );
  });
  paraEtapas.forEach((p, i) => (p.etapas = etapas[i] ?? null));
  const semEtapas = paraEtapas.filter((p) => p.etapas === null && !doPeriodo.includes(p)).length;
  if (semEtapas) avisos.push(`As etapas de ${semEtapas} peças abertas ou de depois do período não foram lidas a tempo; a carga e as atrasadas de agora podem estar incompletas.`);

  /* 3. histórico --------------------------------------------------------- */
  const historicos = await emParalelo(doPeriodo, AO_MESMO_TEMPO, t0 + PRAZO_HISTORICO, async (p) => {
    const ev = await todasAsana<{ resource_subtype: string; created_at: string }>(
      `/tasks/${p.gid}/stories?opt_fields=resource_subtype,created_at`,
      token,
      5,
    );
    return resumirHistorico(ev.map((e) => ({ tipo: e.resource_subtype, em: e.created_at })));
  });
  doPeriodo.forEach((p, i) => (p.historico = historicos[i] ?? null));
  const semHistorico = historicos.filter((h) => !h).length;
  if (semHistorico) {
    avisos.push(
      `O histórico (prazo remarcado, comentários, anexos) de ${semHistorico} das ${doPeriodo.length} peças não foi lido a tempo; esses números contam só as outras.`,
    );
  }

  const dados = montarDadosAsana(pecas, periodo, { projetos: vinculos.map((v) => v.nome), avisos });
  return { ok: true, dados };
}

