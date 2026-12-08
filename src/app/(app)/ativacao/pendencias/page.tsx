import { requireUser } from "@/lib/auth";
import { acoesEntre } from "@/lib/ativacao/dados";
import { hojeBR, pendencias, somarDias } from "@/lib/ativacao/regras";
import { Pendencias } from "@/components/ativacao/Pendencias";

export const metadata = { title: "Pendências · Ativação · NIX Gestor" };

/* O que precisa de alguém: ações de 30 dias atrás até as aprovações futuras. */
export default async function PendenciasPage() {
  const user = await requireUser();
  const hoje = hojeBR();
  const acoes = await acoesEntre(somarDias(hoje, -30), somarDias(hoje, 365));
  return <Pendencias lista={pendencias(acoes)} admin={user.role === "ADMIN"} />;
}
