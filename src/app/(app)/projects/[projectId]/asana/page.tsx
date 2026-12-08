import { Suspense } from "react";
import { BarChart3, Loader2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertProjectAccess } from "@/lib/permissions";
import { lerConfigAsana } from "@/lib/asana/api";
import { montarAsana } from "@/lib/asana/dados";
import { lerPeriodoAsana } from "@/lib/asana/metricas";
import type { Periodo } from "@/lib/painel";
import { MolduraPainel } from "@/components/painel/MolduraPainel";
import { PainelAsana } from "@/components/asana/PainelAsana";
import { ConectarAsana, EscolherProjetosAsana, VinculosAsana } from "@/components/asana/ConexaoAsana";

/* A primeira abertura de um período faz centenas de leituras no Asana. As
   leituras param sozinhas em ~55 s (lib/asana/dados); isto é a margem. */
export const maxDuration = 90;

export default async function AsanaPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const { projectId } = await params;
  const sp = await searchParams;
  await assertProjectAccess(user, projectId, false);

  const { periodo, ajuste } = lerPeriodoAsana(sp.de, sp.ate);
  const renovar = typeof sp.atualizar === "string";
  const admin = user.role === "ADMIN";

  const [projeto, config, vinculos] = await Promise.all([
    db.project.findUnique({ where: { id: projectId }, select: { name: true } }),
    lerConfigAsana(),
    db.asanaProjeto.findMany({ where: { projectId }, orderBy: { nome: "asc" }, select: { gid: true, nome: true } }),
  ]);
  const nome = projeto?.name ?? "Projeto";
  const doAmbiente = !!process.env.ASANA_TOKEN?.trim();
  const conectado = doAmbiente || !!config?.token;

  if (!conectado) {
    return (
      <div className="h-full overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <ConectarAsana admin={admin} />
      </div>
    );
  }

  if (!vinculos.length) {
    return (
      <div className="h-full overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <div className="card mx-auto mt-6 max-w-2xl p-7">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-accent" />
            <h2 className="text-[15px] font-semibold">Quais projetos do Asana são deste projeto?</h2>
          </div>
          <div className="mt-3">
            <EscolherProjetosAsana projectId={projectId} projetoGestor={nome} atuais={[]} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <MolduraPainel
      periodo={periodo}
      ajuste={ajuste}
      projeto={nome}
      podeExportar
      fonte="no Asana"
      tituloPdf="Asana"
      limitarHistorico={false}
    >
      <VinculosAsana
        projectId={projectId}
        projetoGestor={nome}
        vinculos={vinculos}
        conexao={admin ? { conta: config?.conta ?? null, workspace: config?.workspaceNome ?? null, doAmbiente } : null}
      />
      <Suspense fallback={<Carregando />}>
        <Conteudo projectId={projectId} periodo={periodo} renovar={renovar} projeto={nome} />
      </Suspense>
    </MolduraPainel>
  );
}

async function Conteudo({
  projectId,
  periodo,
  renovar,
  projeto,
}: {
  projectId: string;
  periodo: Periodo;
  renovar: boolean;
  projeto: string;
}) {
  const r = await montarAsana(projectId, periodo, { renovar });
  if (!r.ok) {
    return (
      <div className="card mx-auto mt-10 max-w-xl p-8 text-center">
        <BarChart3 className="mx-auto h-6 w-6 text-warn" />
        <p className="mt-3 text-[14px] font-medium">Não deu para montar o painel do Asana</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{r.motivo}</p>
      </div>
    );
  }
  return <PainelAsana d={r.dados} projeto={projeto} />;
}

/** Esqueleto da primeira abertura: o mesmo desenho da folha, sem números. */
function Carregando() {
  const bloco = "rounded-[10px] border border-line bg-graphite";
  return (
    <div aria-busy="true" aria-label="Carregando o painel do Asana">
      <div className={`${bloco} flex h-[150px] items-center gap-3 px-8 text-[13px] text-muted`}>
        <Loader2 className="h-4 w-4 animate-spin" /> Lendo as peças e as etapas no Asana… a primeira abertura de um período leva
        de 10 a 60 segundos, conforme o tamanho do projeto.
      </div>
      <div className="mt-10 grid grid-cols-1 animate-pulse gap-3 lg:grid-cols-4">
        <div className={`${bloco} h-[260px] lg:col-span-2 lg:row-span-2 lg:h-auto`} />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${bloco} h-[124px]`} />
        ))}
      </div>
      <div className={`${bloco} mt-10 h-[360px] animate-pulse`} />
    </div>
  );
}
