import { NextResponse } from "next/server";
import { COOKIE } from "@/lib/auth";

/* Apaga um cookie de sessão que não vale mais (token vencido ou usuário
   removido) e leva ao login. Fica em /api porque o proxy não passa por aqui:
   no /login, um cookie presente mandaria de volta para dentro. */
export function GET(req: Request) {
  const res = NextResponse.redirect(new URL("/login", req.url));
  res.cookies.delete(COOKIE);
  return res;
}
