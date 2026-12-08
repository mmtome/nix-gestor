"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Home, Inbox, CheckSquare, LayoutGrid, Headset, Camera, Megaphone, Plus, Star, LogOut, X } from "lucide-react";
import { Wordmark } from "@/components/brand/Logo";
import { Avatar } from "@/components/ui/Avatar";
import { NewProjectModal } from "./NewProjectModal";
import { logoutAction } from "@/actions/auth";
import type { ContextProject } from "./AppContext";
import { MENU_ATIVACAO, itemAtivo } from "@/components/ativacao/menu";

const NAV = [
  { href: "/home", label: "Página inicial", icon: Home },
  { href: "/inbox", label: "Caixa de entrada", icon: Inbox },
  { href: "/my-tasks", label: "Minhas tarefas", icon: CheckSquare },
  { href: "/projects", label: "Projetos", icon: LayoutGrid },
  { href: "/sac", label: "SAC", icon: Headset },
  { href: "/equipamentos", label: "Equipamentos", icon: Camera },
  { href: "/ativacao", label: "Ativação", icon: Megaphone },
];

export function Sidebar({
  projects,
  unread,
  sacPendentes,
  ativPendentes,
  user,
  onFechar,
}: {
  projects: ContextProject[];
  unread: number;
  /** Cards do SAC em "Aguardando resposta". */
  sacPendentes: number;
  /** Ações da Ativação aguardando aprovação. */
  ativPendentes: number;
  user: { name: string; email: string; avatarColor: string };
  /** Fecha a gaveta (celular/tablet). */
  onFechar?: () => void;
}) {
  const pathname = usePathname();
  const [newProject, setNewProject] = useState(false);
  const naAtivacao = pathname === "/ativacao" || pathname.startsWith("/ativacao/");
  const subAtivo = naAtivacao ? itemAtivo(pathname).href : null;

  return (
    <aside className="flex h-dvh w-[272px] max-w-[85vw] shrink-0 flex-col border-r border-line bg-graphite lg:h-auto lg:w-[248px]">
      <div className="flex items-center justify-between px-4 py-4">
        <Link href="/home" className="block">
          <Wordmark />
        </Link>
        {onFechar && (
          <button
            type="button"
            onClick={onFechar}
            className="rounded p-1.5 text-muted transition hover:bg-surface hover:text-text lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="shrink-0 px-2 max-lg:max-h-[55dvh] max-lg:overflow-y-auto">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <div key={href}>
              <Link
                href={href}
                className={`mb-0.5 flex items-center gap-2.5 rounded-md px-2.5 py-2.5 text-[14px] transition lg:py-[7px] lg:text-[13px] ${
                  active
                    ? "bg-brand-soft font-medium text-text"
                    : "text-dim hover:bg-surface hover:text-text"
                }`}
              >
                <Icon className={`h-[15px] w-[15px] ${active ? "text-accent" : "text-muted"}`} />
                <span className="flex-1 truncate">{label}</span>
                {href === "/inbox" && unread > 0 && (
                  <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
                {href === "/sac" && sacPendentes > 0 && (
                  <span className="rounded-full bg-warn px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                    {sacPendentes > 99 ? "99+" : sacPendentes}
                  </span>
                )}
                {href === "/ativacao" && !naAtivacao && ativPendentes > 0 && (
                  <span className="rounded-full bg-warn px-1.5 py-0.5 text-[10px] font-semibold text-ink" title="Ações aguardando aprovação">
                    {ativPendentes > 99 ? "99+" : ativPendentes}
                  </span>
                )}
              </Link>
              {href === "/ativacao" && naAtivacao && (
                <div className="mb-1 ml-[17px] border-l border-line pl-2">
                  {MENU_ATIVACAO.map((m) => {
                    const ativo = subAtivo === m.href;
                    const Icone = m.icone;
                    return (
                      <Link
                        key={m.href}
                        href={m.href}
                        className={`mb-px flex items-center gap-2 rounded-md px-2 py-2 text-[13.5px] transition lg:py-[5px] lg:text-[12.5px] ${
                          ativo ? "bg-surface font-medium text-text" : "text-dim hover:bg-surface hover:text-text"
                        }`}
                      >
                        <Icone className={`h-[14px] w-[14px] shrink-0 ${ativo ? "text-accent" : "text-muted"}`} />
                        <span className="flex-1 truncate">{m.rotulo}</span>
                        {m.href === "/ativacao/pendencias" && ativPendentes > 0 && (
                          <span className="rounded-full bg-warn px-1.5 py-px text-[10px] font-semibold text-ink" title="Ações aguardando aprovação">
                            {ativPendentes > 99 ? "99+" : ativPendentes}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="mt-5 flex items-center justify-between px-4 pb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
          Projetos
        </span>
        <button
          onClick={() => setNewProject(true)}
          className="rounded p-0.5 text-muted transition hover:bg-surface hover:text-text"
          title="Novo projeto"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {projects.length === 0 && (
          <p className="px-2.5 py-2 text-xs text-faint">Nenhum projeto ainda.</p>
        )}
        {projects.map((p) => {
          const active = pathname.startsWith(`/projects/${p.id}`);
          return (
            <Link
              key={p.id}
              href={`/projects/${p.id}/list`}
              className={`mb-0.5 flex items-center gap-2.5 rounded-md px-2.5 py-2.5 text-[14px] transition lg:py-[7px] lg:text-[13px] ${
                active ? "bg-surface font-medium text-text" : "text-dim hover:bg-surface hover:text-text"
              }`}
            >
              <span
                className="h-[11px] w-[11px] shrink-0 rounded-[3px]"
                style={{ backgroundColor: p.color }}
              />
              <span className="flex-1 truncate">{p.name}</span>
              {p.favorite && <Star className="h-3 w-3 shrink-0 fill-warn text-warn" />}
            </Link>
          );
        })}
      </div>

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2.5">
          <Avatar name={user.name} color={user.avatarColor} size="md" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-medium">{user.name}</div>
            <div className="truncate text-[11px] text-faint">{user.email}</div>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded p-1.5 text-muted transition hover:bg-surface hover:text-accent"
              title="Sair"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>

      <NewProjectModal open={newProject} onClose={() => setNewProject(false)} />
    </aside>
  );
}
