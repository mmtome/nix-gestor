import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { lerCadastros, lerPagamentos } from "@/lib/ativacao/dados";
import { CadastrosAtivacao } from "@/components/ativacao/Cadastros";

export const metadata = { title: "Cadastros · Ativação · NIX Gestor" };

export default async function CadastrosPage() {
  const user = await requireUser();
  const admin = user.role === "ADMIN";
  // Dados de pagamento (Pix, CPF, banco) só saem do servidor para administrador.
  const [cadastros, exemplos, pagamentos] = await Promise.all([lerCadastros(), db.ativAcao.count({ where: { exemplo: true } }), admin ? lerPagamentos() : {}]);
  return <CadastrosAtivacao c={cadastros} admin={admin} exemplos={exemplos} pagamentos={pagamentos} />;
}
