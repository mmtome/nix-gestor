import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "./db";
import type { Role } from "./enums";

export const COOKIE = "nix_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 dias (seção 5.1 da spec)

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET não definido no .env");
  return new TextEncoder().encode(s);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarColor: string;
};

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/**
 * Token inválido ou usuário removido → null. Banco fora do ar não é "sem
 * sessão": o erro sobe, porque tratado como deslogado ele faz o /login (que vê
 * o cookie) e a página interna se mandarem um para o outro sem fim.
 */
export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  let userId: string | undefined;
  try {
    const { payload } = await jwtVerify(token, secret());
    userId = payload.sub;
  } catch {
    return null;
  }
  if (!userId) return null;

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, avatarColor: true },
  });
  if (!user) return null;
  return { ...user, role: user.role as Role };
}

/** Usado por toda página autenticada e por toda Server Action. */
export async function requireUser(): Promise<SessionUser> {
  let user: SessionUser | null;
  try {
    user = await getSession();
  } catch (e) {
    console.error("Sessão: o banco não respondeu", e);
    redirect("/fora-do-ar");
  }
  // Cookie que não vale mais é apagado antes do login (/api/sair), senão o
  // proxy manda o /login de volta para dentro.
  if (!user) redirect((await cookies()).has(COOKIE) ? "/api/sair" : "/login");
  return user;
}

export async function verifyCredentials(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? user : null;
}

export const hashPassword = (plain: string) => bcrypt.hash(plain, 10);
