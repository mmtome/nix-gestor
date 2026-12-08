/**
 * Espelho do Asana — regras puras (sem rede e sem banco), com teste em
 * espelhoRegras.test.ts.
 *
 * O espelho traz para o Calendário de cada projeto do gestor as peças dos
 * projetos do Asana ligados a ele (aba Asana): a tarefa, as etapas
 * (subtarefas), os comentários e os arquivos, copiados para o gestor. Só
 * leitura: quem manda é o Asana, e cada leitura regrava o que mudou.
 *
 * Escopo pedido pelo usuário (12/2026): 2026 inteiro e o que vier depois.
 */

import { createHash } from "node:crypto";
// Com extensão: o teste (node --test, sem bundler) importa este arquivo direto.
import { tipoDaEtiqueta, classificarEtapa, normalizar, type Etapa } from "./metricas.ts";
import { diaDe, somarDias } from "../painel.ts";

/** Primeiro dia do espelho: o que foi concluído antes, ou venceu antes e ficou aberto, não entra. */
export const INICIO_ESPELHO = "2026-01-01";

/** Um arquivo acima disso fica só com o link do Asana (o Asana aceita até 100 MB por arquivo). */
export const MAXIMO_BYTES_COPIA = 500 * 1024 * 1024;

/* ------------------------------------------------------------ da API */

export type TarefaApi = {
  gid: string;
  name: string;
  notes?: string | null;
  permalink_url?: string | null;
  created_at: string;
  created_by?: { name?: string | null } | null;
  assignee?: { name?: string | null } | null;
  completed: boolean;
  completed_at: string | null;
  completed_by?: { name?: string | null } | null;
  due_on: string | null;
  due_at: string | null;
  modified_at?: string | null;
  tags?: { name: string }[] | null;
  memberships?: { project?: { gid?: string } | null; section?: { name?: string | null } | null }[] | null;
  custom_fields?: { name?: string | null; display_value?: string | null }[] | null;
};

export type SubtarefaApi = {
  gid: string;
  name: string;
  assignee?: { name?: string | null } | null;
  completed: boolean;
  completed_at: string | null;
  due_on: string | null;
  due_at: string | null;
};

export type AnexoApi = {
  gid: string;
  name: string;
  resource_subtype?: string | null;
  host?: string | null;
  size?: number | null;
  created_at: string;
  permanent_url?: string | null;
  view_url?: string | null;
};

export type HistoriaApi = {
  type?: string | null;
  resource_subtype?: string | null;
  text?: string | null;
  created_at: string;
  created_by?: { name?: string | null } | null;
};

export const CAMPOS_LISTA = [
  "name",
  "notes",
  "permalink_url",
  "created_at",
  "created_by.name",
  "assignee.name",
  "completed",
  "completed_at",
  "completed_by.name",
  "due_on",
  "due_at",
  "modified_at",
  "tags.name",
  "memberships.project.gid",
  "memberships.section.name",
  "custom_fields.name",
  "custom_fields.display_value",
].join(",");
export const CAMPOS_ETAPA = "name,assignee.name,completed,completed_at,due_on,due_at";
export const CAMPOS_ANEXO = "name,resource_subtype,host,size,created_at,permanent_url,view_url";
export const CAMPOS_HISTORIA = "type,resource_subtype,text,created_at,created_by.name";

/* ------------------------------------------------------------ a peça */

export type ResumoPeca = {
  gid: string;
  origemGid: string;
  origemNome: string;
  nome: string;
  descricao: string | null;
  url: string | null;
  secao: string | null;
  tipo: string | null;
  etiquetas: string[];
  responsavel: string | null;
  criadaPor: string | null;
  criadaEm: string;
  prazoDia: string | null;
  prazoHora: string | null;
  concluida: boolean;
  concluidaEm: string | null;
  concluidaPor: string | null;
  modificadaEm: string | null;
  campos: { nome: string; valor: string }[] | null;
  assinatura: string;
};

const TIPOS_DE_POST = new Set(["Story", "Feed", "Reels", "Carrossel", "Material extra", "Anúncios", "TikTok", "LinkedIn"]);

/** O tipo da peça: a primeira etiqueta conhecida (Story, Feed, Reels…); senão a primeira que houver. */
export function tipoDaPeca(etiquetas: string[]): string | null {
  const tipos = etiquetas.map(tipoDaEtiqueta);
  return tipos.find((t) => TIPOS_DE_POST.has(t)) ?? tipos[0] ?? null;
}

const limpo = (s: string | null | undefined) => {
  const t = (s ?? "").trim();
  return t ? t : null;
};

/** A tarefa da lista do Asana no formato do espelho, com a assinatura que diz se ela mudou. */
export function resumoDaTarefa(t: TarefaApi, origem: { gid: string; nome: string }): ResumoPeca {
  const etiquetas = (t.tags ?? []).map((x) => x.name.trim()).filter(Boolean);
  const secao = (t.memberships ?? []).find((m) => m.project?.gid === origem.gid)?.section?.name ?? null;
  const campos = (t.custom_fields ?? [])
    .map((c) => ({ nome: (c.name ?? "").trim(), valor: (c.display_value ?? "").trim() }))
    .filter((c) => c.nome && c.valor);
  const base: Omit<ResumoPeca, "assinatura"> = {
    gid: t.gid,
    origemGid: origem.gid,
    origemNome: origem.nome,
    nome: t.name.trim() || "(sem nome)",
    descricao: limpo(t.notes),
    url: t.permalink_url ?? null,
    secao: limpo(secao),
    tipo: tipoDaPeca(etiquetas),
    etiquetas,
    responsavel: limpo(t.assignee?.name),
    criadaPor: limpo(t.created_by?.name),
    criadaEm: t.created_at,
    prazoDia: t.due_at ? diaDe(t.due_at) : t.due_on,
    prazoHora: t.due_at,
    concluida: t.completed,
    concluidaEm: t.completed ? t.completed_at : null,
    concluidaPor: t.completed ? limpo(t.completed_by?.name) : null,
    modificadaEm: t.modified_at ?? null,
    campos: campos.length ? campos : null,
  };
  return { ...base, assinatura: createHash("sha1").update(JSON.stringify(base)).digest("hex") };
}

/** Entra no espelho: concluída a partir do início, ou aberta com prazo (ou criada, se não tem prazo) a partir dele. */
export function dentroDoEspelho(p: Pick<ResumoPeca, "concluida" | "concluidaEm" | "prazoDia" | "criadaEm">, inicio = INICIO_ESPELHO): boolean {
  if (p.concluida) return !!p.concluidaEm && diaDe(p.concluidaEm) >= inicio;
  if (p.prazoDia) return p.prazoDia >= inicio;
  return diaDe(p.criadaEm) >= inicio;
}

/* ------------------------------------------------------------ o que reler */

export type EstadoPeca = {
  concluida: boolean;
  concluidaEm: Date | null;
  prazoDia: string | null;
  detalheEm: Date | null;
};

/**
 * Peça "viva": aberta com prazo de 30 dias atrás para a frente (ou sem prazo),
 * ou concluída nos últimos 3 dias. Ela é relida a cada passada, porque etapa
 * marcada, arquivo novo e comentário NÃO mudam o modified_at da tarefa-mãe.
 */
export function pecaViva(p: EstadoPeca, agora: number, hoje = diaDe(agora)): boolean {
  if (p.concluida) return !!p.concluidaEm && p.concluidaEm.getTime() >= agora - 3 * 86400_000;
  return !p.prazoDia || p.prazoDia >= somarDias(hoje, -30);
}

/**
 * Prioridade da releitura (menor = antes) ou null se não precisa agora.
 *   0 — nunca lida e viva (o que a equipe está fazendo agora)
 *   1 — viva, lida há mais de `intervaloMs`
 *   2 — nunca lida (ou mudou no Asana), das antigas: a carga do histórico
 */
export function prioridadeDeLeitura(p: EstadoPeca, agora: number, intervaloMs: number): number | null {
  const viva = pecaViva(p, agora);
  if (!p.detalheEm) return viva ? 0 : 2;
  if (viva && p.detalheEm.getTime() < agora - intervaloMs) return 1;
  return null;
}

/* ------------------------------------------------------------ etapas e comentários */

export type EtapaEspelho = {
  gid: string;
  nome: string;
  etapa: Etapa;
  responsavel: string | null;
  concluida: boolean;
  concluidaEm: string | null;
  prazoDia: string | null;
  prazoHora: string | null;
};

export function etapaDaSubtarefa(s: SubtarefaApi): EtapaEspelho {
  return {
    gid: s.gid,
    nome: s.name.trim() || "(sem nome)",
    etapa: classificarEtapa(s.name),
    responsavel: limpo(s.assignee?.name),
    concluida: s.completed,
    concluidaEm: s.completed ? s.completed_at : null,
    prazoDia: s.due_at ? diaDe(s.due_at) : s.due_on,
    prazoHora: s.due_at,
  };
}

export type ComentarioEspelho = { autor: string | null; texto: string; em: string };

/** Só os comentários (o resto da história é sistema: "mudou o prazo", "anexou"…), os 80 mais recentes. */
export function comentariosDaHistoria(h: HistoriaApi[]): ComentarioEspelho[] {
  return h
    .filter((x) => (x.type === "comment" || x.resource_subtype === "comment_added") && limpo(x.text))
    .map((x) => ({ autor: limpo(x.created_by?.name), texto: x.text!.trim(), em: x.created_at }))
    .slice(-80);
}

/* ------------------------------------------------------------ arquivos */

export type ClasseArquivo = "imagem" | "video" | "pdf" | "outro";

const POR_EXTENSAO: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  avif: "image/avif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  avi: "video/x-msvideo",
  mkv: "video/x-matroska",
  pdf: "application/pdf",
  psd: "image/vnd.adobe.photoshop",
  ai: "application/postscript",
  zip: "application/zip",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  txt: "text/plain",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const extensao = (nome: string) => (nome.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? "").toLowerCase();

/** O tipo do arquivo: o que o servidor disse, se disse algo útil; senão, pela extensão do nome. */
export function tipoMime(doServidor: string | null | undefined, nome: string): string {
  const s = (doServidor ?? "").split(";")[0].trim().toLowerCase();
  if (s && s !== "application/octet-stream" && s !== "binary/octet-stream") return s;
  return POR_EXTENSAO[extensao(nome)] ?? "application/octet-stream";
}

export function classeDoArquivo(mime: string | null | undefined, nome: string): ClasseArquivo {
  const m = mime && mime !== "application/octet-stream" ? mime : tipoMime(null, nome);
  // PSD é "image/…" mas navegador nenhum mostra.
  if (m === "image/vnd.adobe.photoshop") return "outro";
  if (m.startsWith("image/")) return "imagem";
  if (m.startsWith("video/")) return "video";
  if (m === "application/pdf") return "pdf";
  return "outro";
}

/** Imagem que o sharp sabe reduzir para a miniatura (HEIC e SVG ficam sem). */
export const temMiniatura = (mime: string) => /^image\/(jpeg|png|webp|gif|avif|tiff)$/.test(mime);

/** Nome de arquivo seguro para o caminho no Blob: sem acento, sem espaço, curto. */
export function nomeSeguro(nome: string): string {
  const ext = extensao(nome);
  const base = normalizar(nome.replace(/\.[a-z0-9]{1,5}$/i, ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "arquivo"}${ext ? "." + ext : ""}`;
}

/* ------------------------------------------------------------ calendário */

const BRASILIA = 3 * 3600_000;

/**
 * Onde a peça cai no calendário: no prazo (com hora, se tiver); sem prazo,
 * no dia em que foi concluída; sem nenhum dos dois, em "Sem data".
 */
export function lugarNoCalendario(p: {
  prazoDia: string | null;
  prazoHora: Date | string | null;
  concluidaEm: Date | string | null;
}): { dia: string | null; hora: string | null; peloFim: boolean } {
  if (p.prazoHora) {
    const t = new Date(new Date(p.prazoHora).getTime() - BRASILIA).toISOString();
    return { dia: t.slice(0, 10), hora: t.slice(11, 16), peloFim: false };
  }
  if (p.prazoDia) return { dia: p.prazoDia, hora: null, peloFim: false };
  if (p.concluidaEm) return { dia: diaDe(p.concluidaEm), hora: null, peloFim: true };
  return { dia: null, hora: null, peloFim: false };
}
