import "server-only";
import { db } from "@/lib/db";
import { decifrar } from "@/lib/meta";

/* ============================================================================
   Asana — leitura pela API (só GET; o gestor nunca escreve no Asana).

   O token é o pessoal (app.asana.com/0/my-apps) de quem conectou: o gestor
   enxerga o que essa pessoa enxerga. Fica cifrado no banco (AsanaConfig);
   ASANA_TOKEN no ambiente vale mais (é o que o `npm run dev` usa).

   Limites do Asana: 1.500 leituras por minuto no plano pago e até 50 ao
   mesmo tempo. Aqui vão 12 por vez, e um 429 espera o Retry-After.
   ========================================================================== */

export const API_ASANA = "https://app.asana.com/api/1.0";

export async function lerConfigAsana() {
  return db.asanaConfig.findUnique({ where: { id: "asana" } });
}

/** O token em uso, ou null se ninguém conectou. */
export async function tokenAsana(): Promise<string | null> {
  const doAmbiente = process.env.ASANA_TOKEN?.trim();
  if (doAmbiente) return doAmbiente;
  const c = await lerConfigAsana();
  if (!c?.token) return null;
  try {
    return decifrar(c.token);
  } catch {
    return null; // AUTH_SECRET mudou: o token precisa ser colado de novo
  }
}

export class ErroAsana extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ErroAsana";
  }
}

function motivo(status: number, corpo: { errors?: { message?: string }[] }): string {
  const msg = corpo.errors?.[0]?.message ?? "";
  if (status === 401) return "O token do Asana não vale mais (foi apagado ou expirou). Conecte de novo.";
  if (status === 403) return "O token não tem acesso a este projeto do Asana.";
  if (status === 404) return "Projeto ou tarefa não encontrado no Asana (pode ter sido apagado).";
  if (status === 402) return "Este recurso só existe no plano pago do Asana.";
  return `Asana: ${msg || "HTTP " + status}`;
}

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Um GET, com até 3 novas tentativas quando o Asana pede calma (429) ou falha do lado dele. */
export async function getAsana<T>(caminho: string, token: string): Promise<T> {
  for (let tentativa = 0; ; tentativa++) {
    const r = await fetch(API_ASANA + caminho, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (r.ok) return (await r.json()) as T;
    const corpo = await r.json().catch(() => ({}));
    const repetir = r.status === 429 || r.status >= 500;
    if (!repetir || tentativa >= 3) throw new ErroAsana(motivo(r.status, corpo), r.status);
    const pedido = Number(r.headers.get("retry-after"));
    await espera(Number.isFinite(pedido) && pedido > 0 ? pedido * 1000 : 1000 * 2 ** tentativa);
  }
}

type Pagina<T> = { data: T[]; next_page?: { offset?: string } | null };

/** Todas as páginas (100 por vez). */
export async function todasAsana<T>(caminho: string, token: string, maxPaginas = 60): Promise<T[]> {
  const sep = caminho.includes("?") ? "&" : "?";
  let out: T[] = [];
  let offset: string | undefined;
  for (let i = 0; i < maxPaginas; i++) {
    const p = await getAsana<Pagina<T>>(`${caminho}${sep}limit=100${offset ? `&offset=${offset}` : ""}`, token);
    out = out.concat(p.data ?? []);
    offset = p.next_page?.offset;
    if (!offset) break;
  }
  return out;
}

/**
 * Roda `fn` em cada item, `n` por vez, até o instante `ate` (ms). O que não
 * começou a tempo volta como undefined, e quem chamou decide o aviso.
 */
export async function emParalelo<T, R>(
  itens: T[],
  n: number,
  ate: number,
  fn: (x: T) => Promise<R>,
): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = new Array(itens.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, itens.length) }, async () => {
      while (i < itens.length && Date.now() < ate) {
        const k = i++;
        try {
          out[k] = await fn(itens[k]);
        } catch (e) {
          if (e instanceof ErroAsana && e.status === 401) throw e;
          out[k] = undefined;
        }
      }
    }),
  );
  return out;
}

/* ------------------------------------------------------------ descoberta */

export type ContaAsana = { nome: string; workspaces: { gid: string; nome: string; organizacao: boolean }[] };

export async function contaDoToken(token: string): Promise<ContaAsana> {
  const r = await getAsana<{
    data: { name: string; workspaces: { gid: string; name: string; is_organization?: boolean }[] };
  }>("/users/me?opt_fields=name,workspaces.name,workspaces.is_organization", token);
  return {
    nome: r.data.name,
    workspaces: r.data.workspaces.map((w) => ({ gid: w.gid, nome: w.name, organizacao: !!w.is_organization })),
  };
}

export type ProjetoAsana = { gid: string; nome: string; time: string | null; mexidoEm: string | null };

/** Projetos ativos do workspace, do mais mexido ao menos (sem os "tarefas atribuídas a fulano"). */
export async function projetosDoWorkspace(token: string, workspaceGid: string): Promise<ProjetoAsana[]> {
  const ps = await todasAsana<{ gid: string; name: string; team?: { name?: string } | null; modified_at?: string }>(
    `/workspaces/${workspaceGid}/projects?archived=false&opt_fields=name,team.name,modified_at`,
    token,
    20,
  );
  return ps
    .filter((p) => !/previously assigned tasks|anteriormente atribu/i.test(p.name))
    .map((p) => ({ gid: p.gid, nome: p.name.trim(), time: p.team?.name ?? null, mexidoEm: p.modified_at ?? null }))
    .sort((a, b) => (b.mexidoEm ?? "").localeCompare(a.mexidoEm ?? ""));
}
