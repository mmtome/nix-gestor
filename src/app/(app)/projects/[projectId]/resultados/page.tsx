import { Suspense } from "react";
import Link from "next/link";
import { BarChart3, Loader2, PlugZap } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertProjectAccess } from "@/lib/permissions";
import { lerPeriodo, type Periodo } from "@/lib/painel";
import { montarPainel } from "@/lib/painelDados";
import { MolduraPainel } from "@/components/painel/MolduraPainel";
import { Painel } from "@/components/painel/Painel";

/* A primeira abertura de um período faz dezenas de chamadas à Meta. As
   leituras param sozinhas em ~50 s (painelDados); isto é a margem. */
export const maxDuration = 90;

export default async function ResultadosPage({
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

  const { periodo, ajuste } = lerPeriodo(sp.de, sp.ate);
  const renovar = typeof sp.atualizar === "string";

  const [projeto, conta] = await Promise.all([
    db.project.findUnique({ where: { id: projectId }, select: { name: true } }),
    db.instagramAccount.findUnique({ where: { projectId }, select: { igUserId: true, accessToken: true } }),
  ]);
  const conectada = !!(conta?.igUserId && conta.accessToken);
  const nome = projeto?.name ?? "Projeto";

  return (
    <MolduraPainel periodo={periodo} ajuste={ajuste} projeto={nome} podeExportar={conectada}>
      {conectada ? (
        <Suspense fallback={<Carregando />}>
          <Conteudo projectId={projectId} periodo={periodo} renovar={renovar} projeto={nome} />
        </Suspense>
      ) : (
        <SemConta projectId={projectId} />
      )}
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
  const r = await montarPainel(projectId, periodo, { renovar });
  if (!r.ok) {
    if (r.semConta) return <SemConta projectId={projectId} />;
    return (
      <div className="card mx-auto mt-10 max-w-xl p-8 text-center">
        <BarChart3 className="mx-auto h-6 w-6 text-warn" />
        <p className="mt-3 text-[14px] font-medium">Não deu para montar o dashboard</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{r.motivo}</p>
        <p className="mt-3 text-[12px] text-faint">
          Se a conexão com o Instagram expirou, conecte de novo na aba{" "}
          <Link href={`/projects/${projectId}/relatorio`} className="text-accent underline">
            Relatório
          </Link>
          .
        </p>
      </div>
    );
  }
  return <Painel d={r.dados} projeto={projeto} />;
}

function SemConta({ projectId }: { projectId: string }) {
  return (
    <div className="card mx-auto mt-10 max-w-xl p-8 text-center">
      <PlugZap className="mx-auto h-6 w-6 text-accent" />
      <p className="mt-3 text-[14px] font-medium">Conecte o Instagram para ver o dashboard</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
        O dashboard busca os números direto na API da Meta, com a mesma conta usada pelo relatório.
      </p>
      <Link href={`/projects/${projectId}/relatorio`} className="btn-primary mt-5">
        Ir para Relatório
      </Link>
    </div>
  );
}

/** Esqueleto da primeira abertura: o mesmo desenho da folha, sem números. */
function Carregando() {
  const bloco = "rounded-[10px] border border-line bg-graphite";
  return (
    <div aria-busy="true" aria-label="Carregando o dashboard">
      <div className={`${bloco} flex h-[150px] items-center gap-3 px-8 text-[13px] text-muted`}>
        <Loader2 className="h-4 w-4 animate-spin" /> Buscando os números na API da Meta… a primeira abertura de um
        período leva alguns segundos (até um minuto em períodos longos de contas grandes).
      </div>
      <div className="mt-10 grid grid-cols-1 animate-pulse gap-3 lg:grid-cols-4">
        <div className={`${bloco} h-[260px] lg:col-span-2 lg:row-span-2 lg:h-auto`} />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${bloco} h-[124px]`} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 animate-pulse gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${bloco} h-[124px]`} />
        ))}
      </div>
      <div className={`${bloco} mt-10 h-[360px] animate-pulse`} />
    </div>
  );
}
