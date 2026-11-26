import type { Metadata } from "next";
import Link from "next/link";
import { Symbol } from "@/components/brand/Logo";

export const metadata: Metadata = { title: "Fora do ar · NIX Gestor" };

/* Para onde requireUser() manda quando o banco não responde, em vez de tratar
   como deslogado e cair num vaivém de redirecionamentos com o login. */
export default function ForaDoArPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-[400px]">
        <Symbol className="mb-8 h-8 w-8" />
        <h1 className="text-xl font-semibold tracking-tight">O gestor está sem acesso ao banco de dados</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Costuma ser passageiro. Se continuar, avise o Matheus: pode ser o limite mensal do plano
          gratuito do banco.
        </p>
        <Link href="/home" className="btn-primary mt-6 inline-flex py-2.5">
          Tentar de novo
        </Link>
      </div>
    </main>
  );
}
