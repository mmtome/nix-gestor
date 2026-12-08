import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { deleteFile, putFile, putStream } from "@/lib/storage";
import { inicioDoDia } from "@/lib/painel";
import { ErroAsana, emParalelo, getAsana, tokenAsana } from "./api";
import {
  CAMPOS_ANEXO,
  CAMPOS_ETAPA,
  CAMPOS_HISTORIA,
  CAMPOS_LISTA,
  INICIO_ESPELHO,
  MAXIMO_BYTES_COPIA,
  comentariosDaHistoria,
  dentroDoEspelho,
  etapaDaSubtarefa,
  nomeSeguro,
  prioridadeDeLeitura,
  resumoDaTarefa,
  temMiniatura,
  tipoMime,
  type AnexoApi,
  type HistoriaApi,
  type ResumoPeca,
  type SubtarefaApi,
  type TarefaApi,
} from "./espelhoRegras";

/* ============================================================================
   Espelho do Asana — a leitura.

   Cada passada, por projeto do gestor ligado ao Asana:
     1. LISTA: todas as peças dos projetos do Asana ligados (concluídas desde
        01/01/2026 + abertas), ~10 chamadas por projeto. Grava só o que mudou
        (assinatura) e apaga o que sumiu do Asana — só se a lista veio inteira.
     2. LEITURA: etapas, arquivos (da peça e de cada etapa) e comentários.
        Peça nova ou alterada é lida uma vez; peça "viva" (aberta, ou
        concluída há até 3 dias) é relida a cada passada, porque etapa
        marcada, arquivo e comentário não mudam o modified_at da tarefa-mãe.
        ~9 chamadas por peça.
     3. CÓPIA: os arquivos novos vão para o Blob (privado); imagem ganha
        miniatura. Os mais recentes primeiro. Arquivo fora do Asana (Drive,
        Dropbox, link) fica só com o endereço.
   Cada fase tem hora para acabar; o que não coube continua na próxima
   passada (a primeira carga de 2026 leva algumas).

   Roda de hora em hora, das 9h às 18h de segunda a sexta (vercel.json), e
   pelo botão "Atualizar agora" do Calendário. Uma trava por projeto impede
   duas leituras juntas.
   ========================================================================== */

const TRAVA_MS = 6 * 60_000;
/** Peça viva lida há mais disto é relida (a leitura automática é de hora em hora). */
export const RELER_VIVAS_MS = 50 * 60_000;
const LEITURAS_JUNTAS = 8;
const COPIAS_JUNTAS = 4;
const LADO_MINIATURA = 480;
/** Até este tamanho o arquivo é copiado de uma vez (e a imagem ganha miniatura); acima, vai em partes. */
const INTEIRO_ATE = 25 * 1024 * 1024;

export type ResumoEspelho = {
  projectId: string;
  projeto: string;
  ok: boolean;
  erro?: string;
  avisos: string[];
  pecas: number;
  novas: number;
  alteradas: number;
  removidas: number;
  lidas: number;
  faltamLer: number;
  copiados: number;
  mbCopiados: number;
  faltamCopiar: number;
  segundos: number;
};

type Pagina<T> = { data: T[]; next_page?: { offset?: string } | null };

/** Todas as páginas, dizendo se chegou ao fim (para não apagar nada com lista pela metade). */
async function listar<T>(caminho: string, token: string, maxPaginas = 80): Promise<{ itens: T[]; completa: boolean }> {
  const sep = caminho.includes("?") ? "&" : "?";
  const itens: T[] = [];
  let offset: string | undefined;
  for (let i = 0; i < maxPaginas; i++) {
    const p = await getAsana<Pagina<T>>(`${caminho}${sep}limit=100${offset ? `&offset=${offset}` : ""}`, token);
    itens.push(...(p.data ?? []));
    offset = p.next_page?.offset;
    if (!offset) return { itens, completa: true };
  }
  return { itens, completa: false };
}

const mensagem = (e: unknown) => (e instanceof Error ? e.message : "erro desconhecido");
const vencido401 = (e: unknown) => e instanceof ErroAsana && e.status === 401;

async function apagarArquivos(keys: (string | null)[]) {
  const lista = keys.filter((k): k is string => !!k);
  for (let i = 0; i < lista.length; i += 10) await Promise.all(lista.slice(i, i + 10).map(deleteFile));
}

/** Apaga peças do espelho e os arquivos copiados delas. */
async function apagarPecas(ids: string[]) {
  for (let i = 0; i < ids.length; i += 300) {
    const lote = ids.slice(i, i + 300);
    const anexos = await db.asanaAnexo.findMany({ where: { pecaId: { in: lote } }, select: { arquivoKey: true, miniKey: true } });
    await apagarArquivos(anexos.flatMap((a) => [a.arquivoKey, a.miniKey]));
    await db.asanaPeca.deleteMany({ where: { id: { in: lote } } });
  }
}

/** Apaga tudo do espelho de um projeto (usado ao excluir o projeto). */
export async function apagarEspelhoDoProjeto(projectId: string) {
  const ids = await db.asanaPeca.findMany({ where: { projectId }, select: { id: true } });
  await apagarPecas(ids.map((p) => p.id));
}

async function travar(projectId: string): Promise<boolean> {
  await db.asanaSincronia.upsert({ where: { projectId }, create: { projectId }, update: {} });
  const r = await db.asanaSincronia.updateMany({
    where: { projectId, OR: [{ rodandoDesde: null }, { rodandoDesde: { lt: new Date(Date.now() - TRAVA_MS) } }] },
    data: { rodandoDesde: new Date() },
  });
  return r.count === 1;
}

const dadosDaPeca = (p: ResumoPeca) => ({
  gid: p.gid,
  origemGid: p.origemGid,
  origemNome: p.origemNome,
  nome: p.nome,
  descricao: p.descricao,
  url: p.url,
  secao: p.secao,
  tipo: p.tipo,
  etiquetas: p.etiquetas,
  responsavel: p.responsavel,
  criadaPor: p.criadaPor,
  criadaEm: new Date(p.criadaEm),
  prazoDia: p.prazoDia,
  prazoHora: p.prazoHora ? new Date(p.prazoHora) : null,
  concluida: p.concluida,
  concluidaEm: p.concluidaEm ? new Date(p.concluidaEm) : null,
  concluidaPor: p.concluidaPor,
  modificadaEm: p.modificadaEm ? new Date(p.modificadaEm) : null,
  campos: p.campos ?? Prisma.DbNull,
  assinatura: p.assinatura,
});

/* ------------------------------------------------------------ 1. lista */

async function lerLista(
  token: string,
  projectId: string,
  vinculos: { gid: string; nome: string }[],
  r: ResumoEspelho,
) {
  const desde = encodeURIComponent(inicioDoDia(INICIO_ESPELHO).toISOString());
  const vistos = new Map<string, ResumoPeca>();
  let completa = true;

  for (const v of vinculos) {
    try {
      const l = await listar<TarefaApi>(`/projects/${v.gid}/tasks?completed_since=${desde}&opt_fields=${CAMPOS_LISTA}`, token);
      if (!l.completa) {
        completa = false;
        r.avisos.push(`O projeto "${v.nome}" tem peças demais para uma leitura; as últimas ficaram para a próxima.`);
      }
      for (const t of l.itens) {
        const p = resumoDaTarefa(t, v);
        // Uma tarefa em dois projetos ligados entra uma vez só.
        if (dentroDoEspelho(p) && !vistos.has(p.gid)) vistos.set(p.gid, p);
      }
    } catch (e) {
      if (vencido401(e)) throw e;
      completa = false;
      r.avisos.push(`Não deu para ler "${v.nome}" no Asana: ${mensagem(e)}`);
    }
  }

  const existentes = await db.asanaPeca.findMany({ where: { projectId }, select: { id: true, gid: true, assinatura: true } });
  const porGid = new Map(existentes.map((e) => [e.gid, e]));

  const novas = [...vistos.values()].filter((p) => !porGid.has(p.gid));
  for (let i = 0; i < novas.length; i += 200) {
    await db.asanaPeca.createMany({
      data: novas.slice(i, i + 200).map((p) => ({ projectId, ...dadosDaPeca(p) })),
      skipDuplicates: true,
    });
  }

  // Mudou no Asana: regrava e marca para ler de novo (etapas e arquivos ficam até a releitura).
  const alteradas = [...vistos.values()].filter((p) => {
    const e = porGid.get(p.gid);
    return e && e.assinatura !== p.assinatura;
  });
  for (let i = 0; i < alteradas.length; i += 10) {
    await Promise.all(
      alteradas.slice(i, i + 10).map((p) =>
        db.asanaPeca.update({ where: { id: porGid.get(p.gid)!.id }, data: { ...dadosDaPeca(p), detalheEm: null } }),
      ),
    );
  }

  let removidas = 0;
  if (completa) {
    const sumiram = existentes.filter((e) => !vistos.has(e.gid)).map((e) => e.id);
    await apagarPecas(sumiram);
    removidas = sumiram.length;
  }

  r.novas = novas.length;
  r.alteradas = alteradas.length;
  r.removidas = removidas;
  return completa;
}

/** Peças de vínculos desfeitos na aba Asana saem do espelho. */
async function limparDesligadas(projectId?: string) {
  const vinculos = await db.asanaProjeto.findMany({
    where: projectId ? { projectId } : {},
    select: { projectId: true, gid: true },
  });
  const orfas = await db.asanaPeca.findMany({
    where: {
      ...(projectId ? { projectId } : {}),
      NOT: { OR: vinculos.map((v) => ({ projectId: v.projectId, origemGid: v.gid })) },
    },
    select: { id: true },
  });
  await apagarPecas(orfas.map((o) => o.id));
}

/* ------------------------------------------------------------ 2. leitura */

type AnexoComEtapa = AnexoApi & { etapa: { gid: string; nome: string } | null };

async function lerPeca(token: string, peca: { id: string; gid: string }) {
  const subs = await listar<SubtarefaApi>(`/tasks/${peca.gid}/subtasks?opt_fields=${CAMPOS_ETAPA}`, token, 5);
  const anexos: AnexoComEtapa[] = (
    await listar<AnexoApi>(`/attachments?parent=${peca.gid}&opt_fields=${CAMPOS_ANEXO}`, token, 5)
  ).itens.map((a) => ({ ...a, etapa: null }));
  for (const s of subs.itens) {
    const doS = await listar<AnexoApi>(`/attachments?parent=${s.gid}&opt_fields=${CAMPOS_ANEXO}`, token, 3);
    anexos.push(...doS.itens.map((a) => ({ ...a, etapa: { gid: s.gid, nome: s.name.trim() || "(sem nome)" } })));
  }
  const historia = await listar<HistoriaApi>(`/tasks/${peca.gid}/stories?opt_fields=${CAMPOS_HISTORIA}`, token, 5);

  const etapas = subs.itens.map(etapaDaSubtarefa);
  await db.asanaPeca.update({
    where: { id: peca.id },
    data: {
      etapas,
      etapasTotal: etapas.length,
      etapasFeitas: etapas.filter((e) => e.concluida).length,
      comentarios: comentariosDaHistoria(historia.itens),
      detalheEm: new Date(),
    },
  });
  await gravarAnexos(peca.id, anexos);
}

async function gravarAnexos(pecaId: string, anexos: AnexoComEtapa[]) {
  const unicos = new Map<string, AnexoComEtapa>();
  for (const a of anexos) if (!unicos.has(a.gid)) unicos.set(a.gid, a);

  const atuais = await db.asanaAnexo.findMany({
    where: { pecaId },
    select: { id: true, gid: true, nome: true, etapaGid: true, arquivoKey: true, miniKey: true },
  });
  const porGid = new Map(atuais.map((a) => [a.gid, a]));

  const sumidos = atuais.filter((a) => !unicos.has(a.gid));
  if (sumidos.length) {
    await apagarArquivos(sumidos.flatMap((a) => [a.arquivoKey, a.miniKey]));
    await db.asanaAnexo.deleteMany({ where: { id: { in: sumidos.map((a) => a.id) } } });
  }

  const host = (a: AnexoApi) => a.resource_subtype || a.host || "asana";
  const novos = [...unicos.values()].filter((a) => !porGid.has(a.gid));
  if (novos.length) {
    await db.asanaAnexo.createMany({
      data: novos.map((a) => ({
        pecaId,
        gid: a.gid,
        etapaGid: a.etapa?.gid ?? null,
        etapaNome: a.etapa?.nome ?? null,
        nome: a.name?.trim() || "arquivo",
        host: host(a),
        tamanho: a.size ?? null,
        criadoEm: new Date(a.created_at),
        // Do Asana: o link permanente (abre no Asana, com login) fica de reserva.
        linkExterno: host(a) === "asana" ? (a.permanent_url ?? null) : (a.view_url ?? a.permanent_url ?? null),
        tipoMime: tipoMime(null, a.name ?? ""),
      })),
      skipDuplicates: true,
    });
  }

  for (const a of unicos.values()) {
    const e = porGid.get(a.gid);
    const nome = a.name?.trim() || "arquivo";
    if (e && (e.nome !== nome || e.etapaGid !== (a.etapa?.gid ?? null))) {
      await db.asanaAnexo.update({
        where: { id: e.id },
        data: { nome, etapaGid: a.etapa?.gid ?? null, etapaNome: a.etapa?.nome ?? null },
      });
    }
  }
}

/* ------------------------------------------------------------ 3. cópia */

type Pendente = { id: string; gid: string; nome: string; tamanho: number | null; peca: { gid: string; projectId: string } };

async function copiar(token: string, a: Pendente, conta: Map<string, { n: number; bytes: number }>) {
  const falhou = (erro: string, definitivo = false) =>
    db.asanaAnexo
      .update({ where: { id: a.id }, data: definitivo ? { tentativas: 3, erro } : { tentativas: { increment: 1 }, erro } })
      .catch(() => undefined);

  try {
    // O link de download do Asana vale ~2 min: pede na hora.
    const info = await getAsana<{ data: { download_url?: string | null; size?: number | null } }>(
      `/attachments/${a.gid}?opt_fields=download_url,size`,
      token,
    );
    const url = info.data.download_url;
    if (!url) return void (await falhou("O Asana não libera este arquivo para download; fica o link.", true));
    const tamanho = info.data.size ?? a.tamanho ?? 0;
    if (tamanho > MAXIMO_BYTES_COPIA) {
      return void (await falhou(`Arquivo de ${Math.round(tamanho / 1048576)} MB, grande demais para copiar; fica o link do Asana.`, true));
    }

    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok || !r.body) throw new Error(`o download falhou (HTTP ${r.status})`);
    const mime = tipoMime(r.headers.get("content-type"), a.nome);
    const caminho = `asana/${a.peca.projectId}/${a.peca.gid}/${a.gid}-${nomeSeguro(a.nome)}`;
    const declarado = Number(r.headers.get("content-length")) || tamanho;

    let arquivoKey: string;
    let miniKey: string | null = null;
    let bytes = declarado;
    if (declarado && declarado <= INTEIRO_ATE) {
      const buf = Buffer.from(await r.arrayBuffer());
      bytes = buf.length;
      arquivoKey = await putFile(caminho, buf, mime);
      if (temMiniatura(mime)) {
        try {
          const sharp = (await import("sharp")).default;
          const mini = await sharp(buf)
            .rotate()
            .resize({ width: LADO_MINIATURA, height: LADO_MINIATURA, fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: 72 })
            .toBuffer();
          miniKey = await putFile(caminho.replace(/\.[a-z0-9]{1,5}$/i, "") + ".mini.jpg", mini, "image/jpeg");
        } catch {
          miniKey = null; // imagem que o sharp não abre: fica sem miniatura, o original serve
        }
      }
    } else {
      arquivoKey = await putStream(caminho, r.body, mime);
    }

    try {
      await db.asanaAnexo.update({
        where: { id: a.id },
        data: { arquivoKey, miniKey, tipoMime: mime, tamanho: bytes || null, copiadoEm: new Date(), erro: null },
      });
    } catch {
      // O arquivo sumiu do Asana enquanto copiava: não deixa cópia solta.
      await apagarArquivos([arquivoKey, miniKey]);
      return;
    }
    const c = conta.get(a.peca.projectId) ?? { n: 0, bytes: 0 };
    c.n++;
    c.bytes += bytes || 0;
    conta.set(a.peca.projectId, c);
  } catch (e) {
    if (vencido401(e)) throw e;
    await falhou(mensagem(e).slice(0, 300));
  }
}

/* ------------------------------------------------------------ a passada */

export async function sincronizarEspelho(opts: {
  /** Instante (ms) em que tudo precisa ter terminado. */
  ate: number;
  /** Só este projeto do gestor (botão "Atualizar agora"); sem ele, todos. */
  projectId?: string;
  /** Peça viva lida há mais que isto é relida. */
  releituraMs?: number;
}): Promise<ResumoEspelho[]> {
  const t0 = Date.now();
  const releituraMs = opts.releituraMs ?? RELER_VIVAS_MS;
  const fimLeitura = Math.min(opts.ate - 20_000, t0 + (opts.ate - t0) * 0.6);
  const fimCopia = opts.ate - 10_000;

  const token = await tokenAsana();
  if (!token) return [];

  await limparDesligadas(opts.projectId);
  const vinculos = await db.asanaProjeto.findMany({
    where: opts.projectId ? { projectId: opts.projectId } : {},
    orderBy: { nome: "asc" },
    select: { projectId: true, gid: true, nome: true, project: { select: { name: true } } },
  });
  const porProjeto = new Map<string, { nome: string; vinculos: { gid: string; nome: string }[] }>();
  for (const v of vinculos) {
    const p = porProjeto.get(v.projectId) ?? { nome: v.project.name, vinculos: [] };
    p.vinculos.push({ gid: v.gid, nome: v.nome });
    porProjeto.set(v.projectId, p);
  }

  const resumos = new Map<string, ResumoEspelho>();
  const listaOk = new Map<string, boolean>();
  const travados: string[] = [];
  let fatal: string | null = null;

  for (const [projectId, p] of porProjeto) {
    const r: ResumoEspelho = {
      projectId,
      projeto: p.nome,
      ok: true,
      avisos: [],
      pecas: 0,
      novas: 0,
      alteradas: 0,
      removidas: 0,
      lidas: 0,
      faltamLer: 0,
      copiados: 0,
      mbCopiados: 0,
      faltamCopiar: 0,
      segundos: 0,
    };
    resumos.set(projectId, r);
    if (!(await travar(projectId))) {
      r.ok = false;
      r.erro = "Outra leitura deste projeto já está em andamento.";
      continue;
    }
    travados.push(projectId);
  }

  try {
    // 1. lista (os projetos em paralelo)
    await Promise.all(
      travados.map(async (projectId) => {
        const r = resumos.get(projectId)!;
        try {
          listaOk.set(projectId, await lerLista(token, projectId, porProjeto.get(projectId)!.vinculos, r));
        } catch (e) {
          if (vencido401(e)) fatal = mensagem(e);
          r.ok = false;
          r.erro = mensagem(e);
        }
      }),
    );
    if (fatal) throw new ErroAsana(fatal, 401);

    // 2. leitura (todas as peças dos projetos travados numa fila só)
    const agora = Date.now();
    const estados = await db.asanaPeca.findMany({
      where: { projectId: { in: travados } },
      select: { id: true, gid: true, projectId: true, concluida: true, concluidaEm: true, prazoDia: true, detalheEm: true },
    });
    const fila = estados
      .map((e) => ({ e, prioridade: prioridadeDeLeitura(e, agora, releituraMs) }))
      .filter((x): x is { e: (typeof estados)[number]; prioridade: number } => x.prioridade !== null)
      .sort((a, b) => a.prioridade - b.prioridade || (b.e.prazoDia ?? "").localeCompare(a.e.prazoDia ?? ""));
    const lidas = await emParalelo(fila, LEITURAS_JUNTAS, fimLeitura, async (x) => {
      await lerPeca(token, x.e);
      return x.e.projectId;
    });
    for (const pid of lidas) if (pid) resumos.get(pid)!.lidas++;

    // 3. cópia dos arquivos (os mais recentes primeiro)
    // Em lotes, até o tempo acabar (cada arquivo é tentado uma vez por passada).
    const conta = new Map<string, { n: number; bytes: number }>();
    const tentados: string[] = [];
    while (Date.now() < fimCopia) {
      const pendentes = await db.asanaAnexo.findMany({
        where: {
          arquivoKey: null,
          host: "asana",
          tentativas: { lt: 3 },
          peca: { projectId: { in: travados } },
          ...(tentados.length ? { id: { notIn: tentados } } : {}),
        },
        orderBy: [{ peca: { prazoDia: { sort: "desc", nulls: "last" } } }, { criadoEm: "desc" }],
        take: 120,
        select: { id: true, gid: true, nome: true, tamanho: true, peca: { select: { gid: true, projectId: true } } },
      });
      if (!pendentes.length) break;
      tentados.push(...pendentes.map((a) => a.id));
      await emParalelo(pendentes, COPIAS_JUNTAS, fimCopia, (a) => copiar(token, a, conta));
    }
    for (const [pid, c] of conta) {
      const r = resumos.get(pid)!;
      r.copiados = c.n;
      r.mbCopiados = Math.round(c.bytes / 104857.6) / 10;
    }
  } catch (e) {
    const msg = vencido401(e) ? mensagem(e) : `A leitura parou: ${mensagem(e)}`;
    for (const pid of travados) {
      const r = resumos.get(pid)!;
      r.ok = false;
      r.erro = r.erro ?? msg;
    }
  } finally {
    for (const pid of travados) {
      const r = resumos.get(pid)!;
      try {
        const [pecas, faltamLer, faltamCopiar] = await Promise.all([
          db.asanaPeca.count({ where: { projectId: pid } }),
          db.asanaPeca.count({ where: { projectId: pid, detalheEm: null } }),
          db.asanaAnexo.count({ where: { arquivoKey: null, host: "asana", tentativas: { lt: 3 }, peca: { projectId: pid } } }),
        ]);
        Object.assign(r, { pecas, faltamLer, faltamCopiar, segundos: Math.round((Date.now() - t0) / 1000) });
      } catch {
        // a contagem é só informativa
      }
      await db.asanaSincronia
        .update({
          where: { projectId: pid },
          data: {
            rodandoDesde: null,
            ...(listaOk.get(pid) ? { lidaEm: new Date() } : {}),
            erro: r.erro ?? (r.avisos.length ? r.avisos.join(" ") : null),
            resumo: r as unknown as Prisma.InputJsonValue,
          },
        })
        .catch(() => undefined);
    }
  }

  return [...resumos.values()];
}
