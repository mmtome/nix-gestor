"use client";

/**
 * A casca do gestor: menu lateral + barra do topo + conteúdo.
 *
 * Tela grande (lg, 1024 px para cima): o menu fica fixo à esquerda.
 * Celular e tablet: o menu vira uma gaveta que abre pelo botão ☰ da barra
 * do topo e fecha ao escolher um destino, tocar fora ou apertar Esc.
 */

import { useEffect, useState } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import type { ContextProject, ContextUser } from "./AppContext";

export function AppShell({
  projects,
  users,
  unread,
  sacPendentes,
  ativPendentes,
  user,
  children,
}: {
  projects: ContextProject[];
  users: ContextUser[];
  unread: number;
  sacPendentes: number;
  ativPendentes: number;
  user: { name: string; email: string; avatarColor: string };
  children: React.ReactNode;
}) {
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  return (
    <div className="flex h-dvh overflow-hidden print:block print:h-auto print:overflow-visible">
      {/* Fundo escuro atrás da gaveta (só celular/tablet). */}
      {menu && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden print:hidden" onClick={() => setMenu(false)} aria-hidden />}
      <div
        className={`fixed inset-y-0 left-0 z-50 flex transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 lg:transition-none print:hidden ${
          menu ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
        // Escolher um destino no menu fecha a gaveta.
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setMenu(false);
        }}
      >
        <Sidebar
          projects={projects}
          unread={unread}
          sacPendentes={sacPendentes}
          ativPendentes={ativPendentes}
          user={user}
          onFechar={() => setMenu(false)}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <div className="contents print:hidden">
          <Topbar projects={projects} users={users} onMenu={() => setMenu(true)} />
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto print:min-h-0 print:overflow-visible">{children}</main>
      </div>
    </div>
  );
}
