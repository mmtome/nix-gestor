import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { AbasAtivacao } from "@/components/ativacao/pecas";

/* ============================================================================
   Aba Ativação: ações de marca em eventos e pontos de venda. Cabeçalho e as
   abas internas (Painel, Ações, Agenda, Pendências, Relatório, Cadastros).
   ========================================================================== */

export const metadata = { title: "Ativação · NIX Gestor" };

export default async function AtivacaoLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const aprovacoes = await db.ativAcao.count({ where: { situacao: "pendente" } });
  return (
    <div className="flex min-h-full flex-col">
      <div className="border-b border-line px-4 pt-5 sm:px-6 print:hidden">
        <h1 className="text-[20px] font-semibold tracking-tight">Ativação</h1>
        <p className="mt-0.5 text-[12.5px] text-muted">
          Ações de marca em eventos e pontos de venda: aprovação, equipe de campo, fotos, resultado e retorno.
        </p>
        <div className="mt-3">
          <AbasAtivacao aprovacoes={aprovacoes} />
        </div>
      </div>
      <div className="flex-1 px-4 py-5 sm:px-6">{children}</div>
    </div>
  );
}
