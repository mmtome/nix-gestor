import { db } from "@/lib/db";
import { INCLUIR_ACAO, escalaParaTela, urlFotoCampo } from "@/lib/ativacao/dados";
import { escalaDoLink } from "@/lib/ativacao/campo";
import { diaDe } from "@/lib/ativacao/regras";
import { AppCampo } from "@/components/ativacao/AppCampo";

/* ============================================================================
   App de campo da promotora: abre pelo link próprio, sem login. Check-in com
   GPS, as 3 fotos, números da ação, ocorrências e check-out.
   ========================================================================== */

export const metadata = { title: "Ação · NIX", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export default async function CampoPage({ params }: Props) {
  const { token } = await params;
  const valido = typeof token === "string" && token.length >= 16 && token.length <= 64;
  const e = valido
    ? await db.ativEscala.findUnique({
        where: { token },
        include: {
          promotora: { select: { id: true, nome: true } },
          fotos: { orderBy: { criadoEm: "asc" } },
          ocorrencias: { orderBy: { criadoEm: "asc" } },
          acao: { include: { evento: INCLUIR_ACAO.evento, marca: INCLUIR_ACAO.marca } },
        },
      })
    : null;

  if (!e) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="text-[17px] font-semibold">Link não encontrado</p>
        <p className="mt-2 text-[13px] text-muted">Este link não vale mais. Peça o link novo para a equipe da NIX.</p>
      </main>
    );
  }

  let bloqueioCheckin: string | null = null;
  let bloqueioEdicao: string | null = null;
  try {
    await escalaDoLink(token, "checkin");
  } catch (err) {
    bloqueioCheckin = err instanceof Error ? err.message : "Indisponível.";
  }
  try {
    await escalaDoLink(token, "editar");
  } catch (err) {
    bloqueioEdicao = err instanceof Error ? err.message : "Indisponível.";
  }

  const a = e.acao;
  return (
    <AppCampo
      token={token}
      escala={escalaParaTela(e, (id) => urlFotoCampo(token, id))}
      acao={{
        titulo: a.titulo,
        evento: a.evento?.nome ?? null,
        marca: a.marca?.nome ?? null,
        local: a.local,
        cidade: a.cidade,
        uf: a.uf,
        dia: diaDe(a.data),
        inicio: a.inicio,
        fim: a.fim,
        lat: a.lat,
        lng: a.lng,
        descricao: a.descricao,
      }}
      bloqueioCheckin={bloqueioCheckin}
      bloqueioEdicao={bloqueioEdicao}
    />
  );
}
