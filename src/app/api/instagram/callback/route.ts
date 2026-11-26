import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { assertProjectAccess } from "@/lib/permissions";
import { refreshAll } from "@/lib/revalidate";
import { contaDoProjeto, contasDoToken, gravarContaDoProjeto, lerEstado, trocarCodigo } from "@/lib/meta";

/* ============================================================================
   Volta do login da Meta (o "URL de redirecionamento" cadastrado no painel).

   Troca o código pelo token, pergunta quais contas o cliente compartilhou e
   grava a do projeto. O token sai daqui cifrado: ele não vence.
   ========================================================================== */

export async function GET(req: Request) {
  const url = new URL(req.url);
  const estado = await lerEstado(url.searchParams.get("state") ?? "");
  if (!estado) return NextResponse.redirect(new URL("/home", url));

  const { projectId } = estado;
  const voltar = (q: string) =>
    NextResponse.redirect(new URL(`/projects/${projectId}/relatorio?${q}`, url));
  const falha = (motivo: string) => voltar("ig=erro&motivo=" + encodeURIComponent(motivo));

  const user = await getSession();
  if (!user || user.id !== estado.userId) return NextResponse.redirect(new URL("/login", url));
  try {
    await assertProjectAccess(user, projectId, true);
  } catch {
    return falha("Sem permissão para editar este projeto.");
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return falha(url.searchParams.get("error_description") || "O login foi cancelado na Meta.");
  }

  let token: string;
  let contas: { id: string; username: string }[];
  try {
    token = await trocarCodigo(code);
    contas = await contasDoToken(token);
  } catch (e) {
    return falha(`A Meta recusou a conexão: ${e instanceof Error ? e.message : "erro desconhecido"}`);
  }

  if (!contas.length) {
    return falha(
      "Nenhuma conta do Instagram foi compartilhada nesse login. Conecte de novo e marque a conta do cliente na tela da Meta.",
    );
  }

  // Um login traz todas as contas que a pessoa liberou, não só a do cliente:
  // fica a que tem o nome do projeto, e o aviso lista as outras ("Trocar
  // conta" no cartão escolhe entre elas sem passar pela Meta de novo).
  const [projeto, atual] = await Promise.all([
    db.project.findUnique({ where: { id: projectId }, select: { name: true } }),
    db.instagramAccount.findUnique({ where: { projectId }, select: { username: true } }),
  ]);
  const escolhida = contaDoProjeto(contas, projeto?.name ?? "", atual?.username);
  const outras = contas.filter((c) => c.id !== escolhida.id).map((c) => c.username);
  const username = escolhida.username || atual?.username || escolhida.id;

  const { trocou } = await gravarContaDoProjeto(projectId, { id: escolhida.id, username }, token);

  refreshAll();
  const q = new URLSearchParams({ ig: "ok", conta: username });
  if (outras.length) q.set("outras", outras.join(","));
  if (trocou) q.set("trocou", "1");
  return voltar(q.toString());
}
