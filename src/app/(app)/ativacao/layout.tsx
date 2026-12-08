import { requireUser } from "@/lib/auth";
import { CabecalhoAtivacao } from "@/components/ativacao/pecas";

/* ============================================================================
   Aba Ativação: ações de marca em eventos e pontos de venda. As telas ficam no
   menu lateral (components/ativacao/menu.ts); aqui só o cabeçalho de cada uma.
   ========================================================================== */

export const metadata = { title: "Ativação · NIX Gestor" };

export default async function AtivacaoLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="flex min-h-full flex-col">
      <CabecalhoAtivacao />
      <div className="flex-1 px-4 py-5 sm:px-6">{children}</div>
    </div>
  );
}
