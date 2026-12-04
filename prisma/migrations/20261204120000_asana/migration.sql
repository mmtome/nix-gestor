-- CreateTable
CREATE TABLE "AsanaConfig" (
    "id" TEXT NOT NULL DEFAULT 'asana',
    "token" TEXT,
    "workspaceGid" TEXT,
    "workspaceNome" TEXT,
    "conta" TEXT,
    "conectadoPor" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AsanaConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsanaProjeto" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "gid" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AsanaProjeto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AsanaProjeto_projectId_gid_key" ON "AsanaProjeto"("projectId", "gid");

-- AddForeignKey
ALTER TABLE "AsanaProjeto" ADD CONSTRAINT "AsanaProjeto_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

