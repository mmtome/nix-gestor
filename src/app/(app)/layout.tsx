import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { visibleProjectIds } from "@/lib/permissions";
import { AppShell } from "@/components/layout/AppShell";
import { TaskDrawer } from "@/components/task/TaskDrawer";
import { AppContextProvider } from "@/components/layout/AppContext";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const projectIds = await visibleProjectIds(user);

  const [projects, unread, users, sacPendentes, ativPendentes] = await Promise.all([
    db.project.findMany({
      where: { id: { in: projectIds }, archived: false },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
        members: { where: { userId: user.id }, select: { favorite: true } },
      },
    }),
    db.notification.count({ where: { userId: user.id, read: false } }),
    db.user.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, avatarColor: true },
    }),
    db.sacCard.count({ where: { status: "novo" } }),
    db.ativAcao.count({ where: { situacao: "pendente" } }),
  ]);

  const navProjects = projects
    .map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      favorite: p.members[0]?.favorite ?? false,
    }))
    // Favoritos primeiro (seção 5.2 da spec), depois alfabético.
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));

  return (
    <AppContextProvider users={users} projects={navProjects} currentUser={user}>
      <AppShell
        projects={navProjects}
        users={users}
        unread={unread}
        sacPendentes={sacPendentes}
        ativPendentes={ativPendentes}
        user={user}
      >
        {children}
      </AppShell>
      <div className="contents print:hidden">
        <TaskDrawer />
      </div>
    </AppContextProvider>
  );
}
