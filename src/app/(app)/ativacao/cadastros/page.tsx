import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { lerCadastros } from "@/lib/ativacao/dados";
import { CadastrosAtivacao } from "@/components/ativacao/Cadastros";

export const metadata = { title: "Cadastros · Ativação · NIX Gestor" };

export default async function CadastrosPage() {
  const user = await requireUser();
  const [cadastros, exemplos] = await Promise.all([lerCadastros(), db.ativAcao.count({ where: { exemplo: true } })]);
  return <CadastrosAtivacao c={cadastros} admin={user.role === "ADMIN"} exemplos={exemplos} />;
}
