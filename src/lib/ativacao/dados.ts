import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  diaDe,
  ehSituacao,
  ehTipoPix,
  ETAPAS_FOTO,
  type AcaoTela,
  type EscalaTela,
  type EtapaFoto,
  type Pagamento,
  type Ref,
  type TipoLancamento,
  tituloCidade,
} from "./regras";

/* ============================================================================
   Aba Ativação: leitura do banco já no formato da tela (AcaoTela).
   ========================================================================== */

export const INCLUIR_ACAO = {
  evento: { select: { id: true, nome: true, project: { select: { id: true, name: true } } } },
  marca: { select: { id: true, nome: true } },
  responsavel: { select: { id: true, name: true } },
  escalas: {
    orderBy: { criadoEm: "asc" },
    include: {
      promotora: { select: { id: true, nome: true } },
      fotos: { orderBy: { criadoEm: "asc" } },
      ocorrencias: { orderBy: { criadoEm: "asc" } },
    },
  },
  lancamentos: { orderBy: [{ data: "asc" }, { criadoEm: "asc" }] },
} satisfies Prisma.AtivAcaoInclude;

type AcaoDoBanco = Prisma.AtivAcaoGetPayload<{ include: typeof INCLUIR_ACAO }>;
type EscalaDoBanco = AcaoDoBanco["escalas"][number];

const etapa = (s: string): EtapaFoto => ((ETAPAS_FOTO as readonly string[]).includes(s) ? (s as EtapaFoto) : "acao");

/** URL da foto para quem está logado no gestor. */
export const urlFotoGestor = (id: string) => `/api/ativacao/foto/${id}`;
/** URL da foto para a promotora, pelo link dela. */
export const urlFotoCampo = (token: string, id: string) => `/api/campo/${token}/foto/${id}`;

export function escalaParaTela(e: EscalaDoBanco, url: (fotoId: string) => string = urlFotoGestor): EscalaTela {
  return {
    id: e.id,
    promotora: e.promotora,
    token: e.token,
    cache: e.cacheCentavos,
    checkin: e.checkinEm?.toISOString() ?? null,
    checkinLat: e.checkinLat,
    checkinLng: e.checkinLng,
    checkinPrecisao: e.checkinPrecisao,
    checkout: e.checkoutEm?.toISOString() ?? null,
    abordagens: e.abordagens,
    amostras: e.amostras,
    vendas: e.vendas,
    leads: e.leads,
    aceitacao: e.aceitacao,
    observacao: e.observacao,
    visto: e.vistoEm?.toISOString() ?? null,
    cachePago: e.cachePagoEm?.toISOString() ?? null,
    cachePagoPor: e.cachePagoPor,
    fotos: e.fotos.map((f) => ({ id: f.id, etapa: etapa(f.etapa), url: url(f.id), em: f.criadoEm.toISOString() })),
    ocorrencias: e.ocorrencias.map((o) => ({
      id: o.id,
      tipo: o.tipo,
      texto: o.texto,
      em: o.criadoEm.toISOString(),
      tratada: !!o.tratadaEm,
      tratadaPor: o.tratadaPor,
      resposta: o.resposta,
    })),
  };
}

export function acaoParaTela(a: AcaoDoBanco): AcaoTela {
  return {
    id: a.id,
    titulo: a.titulo,
    evento: a.evento ? { id: a.evento.id, nome: a.evento.nome } : null,
    projeto: a.evento?.project ? { id: a.evento.project.id, nome: a.evento.project.name } : null,
    marca: a.marca,
    local: a.local,
    cidade: a.cidade,
    uf: a.uf,
    dia: diaDe(a.data),
    inicio: a.inicio,
    fim: a.fim,
    lat: a.lat,
    lng: a.lng,
    situacao: ehSituacao(a.situacao) ? a.situacao : "rascunho",
    publicoEstimado: a.publicoEstimado,
    publicoReal: a.publicoReal,
    metaAbordagens: a.metaAbordagens,
    investimento: a.investimentoCentavos,
    descricao: a.descricao,
    responsavel: a.responsavel ? { id: a.responsavel.id, nome: a.responsavel.name } : null,
    criadoPor: a.criadoPor,
    exemplo: a.exemplo,
    escalas: a.escalas.map((e) => escalaParaTela(e)),
    lancamentos: a.lancamentos.map((l) => ({
      id: l.id,
      tipo: (l.tipo === "retorno" ? "retorno" : "custo") as TipoLancamento,
      categoria: l.categoria,
      valor: l.valorCentavos,
      dia: diaDe(l.data),
      documento: l.documento,
      descricao: l.descricao,
      criadoPor: l.criadoPor,
    })),
  };
}

/** Ações (com tudo) entre dois dias, inclusive. */
export async function acoesEntre(de: string, ate: string, extra: Prisma.AtivAcaoWhereInput = {}): Promise<AcaoTela[]> {
  const lista = await db.ativAcao.findMany({
    where: { ...extra, data: { gte: new Date(`${de}T00:00:00-03:00`), lte: new Date(`${ate}T23:59:59-03:00`) } },
    include: INCLUIR_ACAO,
    orderBy: [{ data: "asc" }, { inicio: "asc" }, { titulo: "asc" }],
  });
  return lista.map(acaoParaTela);
}

/** Todas as ações dos eventos de um projeto do gestor (sem limite de data). */
export async function acoesDoProjeto(projectId: string): Promise<AcaoTela[]> {
  const lista = await db.ativAcao.findMany({
    where: { evento: { projectId } },
    include: INCLUIR_ACAO,
    orderBy: [{ data: "asc" }, { inicio: "asc" }, { titulo: "asc" }],
  });
  return lista.map(acaoParaTela);
}

export type Cadastros = {
  eventos: (Ref & { cidade: string; uf: string; inicio: string | null; fim: string | null; orcamento: number | null; projectId: string | null; exemplo: boolean; acoes: number })[];
  marcas: (Ref & { contato: string; ativa: boolean; exemplo: boolean; acoes: number })[];
  promotoras: (Ref & { whatsapp: string; cidade: string; cache: number | null; observacao: string; ativa: boolean; exemplo: boolean; escalas: number })[];
  usuarios: Ref[];
  projetos: Ref[];
};

export async function lerCadastros(): Promise<Cadastros> {
  const [eventos, marcas, promotoras, usuarios, projetos] = await Promise.all([
    db.ativEvento.findMany({ orderBy: [{ inicio: "desc" }, { nome: "asc" }], include: { _count: { select: { acoes: true } } } }),
    db.ativMarca.findMany({ orderBy: { nome: "asc" }, include: { _count: { select: { acoes: true } } } }),
    db.ativPromotora.findMany({ orderBy: { nome: "asc" }, include: { _count: { select: { escalas: true } } } }),
    db.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.project.findMany({ where: { archived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return {
    eventos: eventos.map((e) => ({
      id: e.id,
      nome: e.nome,
      cidade: e.cidade,
      uf: e.uf,
      inicio: e.inicio ? diaDe(e.inicio) : null,
      fim: e.fim ? diaDe(e.fim) : null,
      orcamento: e.orcamentoCentavos,
      projectId: e.projectId,
      exemplo: e.exemplo,
      acoes: e._count.acoes,
    })),
    marcas: marcas.map((m) => ({ id: m.id, nome: m.nome, contato: m.contato, ativa: m.ativa, exemplo: m.exemplo, acoes: m._count.acoes })),
    promotoras: promotoras.map((p) => ({
      id: p.id,
      nome: p.nome,
      whatsapp: p.whatsapp,
      cidade: p.cidade,
      cache: p.cacheCentavos,
      observacao: p.observacao,
      ativa: p.ativa,
      exemplo: p.exemplo,
      escalas: p._count.escalas,
    })),
    usuarios: usuarios.map((u) => ({ id: u.id, nome: u.name })),
    projetos: projetos.map((p) => ({ id: p.id, nome: p.name })),
  };
}

/**
 * Dados de pagamento da equipe, por id da pessoa. Só para telas de administrador:
 * nunca junte isto a lerCadastros (que vai para todo usuário logado).
 */
export async function lerPagamentos(ids?: string[]): Promise<Record<string, Pagamento>> {
  const lista = await db.ativPromotora.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    select: { id: true, pixTipo: true, pixChave: true, titular: true, documento: true, banco: true, agencia: true, conta: true, pagamentoEm: true, pagamentoPor: true },
  });
  return Object.fromEntries(
    lista.map((p) => [
      p.id,
      {
        pixTipo: ehTipoPix(p.pixTipo) ? p.pixTipo : "",
        pixChave: p.pixChave,
        titular: p.titular,
        documento: p.documento,
        banco: p.banco,
        agencia: p.agencia,
        conta: p.conta,
        atualizadoEm: p.pagamentoEm?.toISOString() ?? null,
        atualizadoPor: p.pagamentoPor,
      },
    ]),
  );
}

/** Opções dos filtros comuns, a partir dos cadastros e das ações carregadas. */
export function opcoesDeFiltro(c: Cadastros, acoes: AcaoTela[]) {
  const cidades = [...new Set(acoes.map((a) => (a.cidade ? tituloCidade(a.cidade) : "")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const nomeProjeto = new Map(c.projetos.map((p) => [p.id, p.nome]));
  const comEvento = new Set(c.eventos.map((e) => e.projectId).filter(Boolean));
  return {
    marcas: c.marcas.map((m) => ({ valor: m.id, rotulo: m.nome })),
    eventos: c.eventos.map((e) => ({ valor: e.id, rotulo: e.projectId ? `${e.nome} · ${nomeProjeto.get(e.projectId) ?? ""}` : e.nome })),
    projetos: c.projetos.filter((p) => comEvento.has(p.id)).map((p) => ({ valor: p.id, rotulo: p.nome })),
    cidades: cidades.map((x) => ({ valor: x, rotulo: x })),
    pessoas: c.promotoras.map((p) => ({ valor: p.id, rotulo: p.nome })),
  };
}
