-- CreateTable
CREATE TABLE "AsanaPeca" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "gid" TEXT NOT NULL,
    "origemGid" TEXT NOT NULL,
    "origemNome" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "url" TEXT,
    "secao" TEXT,
    "tipo" TEXT,
    "etiquetas" TEXT[],
    "responsavel" TEXT,
    "criadaPor" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL,
    "prazoDia" TEXT,
    "prazoHora" TIMESTAMP(3),
    "concluida" BOOLEAN NOT NULL DEFAULT false,
    "concluidaEm" TIMESTAMP(3),
    "concluidaPor" TEXT,
    "modificadaEm" TIMESTAMP(3),
    "campos" JSONB,
    "assinatura" TEXT NOT NULL,
    "etapasFeitas" INTEGER NOT NULL DEFAULT 0,
    "etapasTotal" INTEGER NOT NULL DEFAULT 0,
    "etapas" JSONB,
    "comentarios" JSONB,
    "detalheEm" TIMESTAMP(3),
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AsanaPeca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsanaAnexo" (
    "id" TEXT NOT NULL,
    "pecaId" TEXT NOT NULL,
    "gid" TEXT NOT NULL,
    "etapaGid" TEXT,
    "etapaNome" TEXT,
    "nome" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "tamanho" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL,
    "linkExterno" TEXT,
    "tipoMime" TEXT,
    "arquivoKey" TEXT,
    "miniKey" TEXT,
    "copiadoEm" TIMESTAMP(3),
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT,

    CONSTRAINT "AsanaAnexo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsanaSincronia" (
    "projectId" TEXT NOT NULL,
    "rodandoDesde" TIMESTAMP(3),
    "lidaEm" TIMESTAMP(3),
    "erro" TEXT,
    "resumo" JSONB,

    CONSTRAINT "AsanaSincronia_pkey" PRIMARY KEY ("projectId")
);

-- CreateIndex
CREATE INDEX "AsanaPeca_projectId_prazoDia_idx" ON "AsanaPeca"("projectId", "prazoDia");

-- CreateIndex
CREATE UNIQUE INDEX "AsanaPeca_projectId_gid_key" ON "AsanaPeca"("projectId", "gid");

-- CreateIndex
CREATE INDEX "AsanaAnexo_arquivoKey_idx" ON "AsanaAnexo"("arquivoKey");

-- CreateIndex
CREATE UNIQUE INDEX "AsanaAnexo_pecaId_gid_key" ON "AsanaAnexo"("pecaId", "gid");

-- AddForeignKey
ALTER TABLE "AsanaPeca" ADD CONSTRAINT "AsanaPeca_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsanaAnexo" ADD CONSTRAINT "AsanaAnexo_pecaId_fkey" FOREIGN KEY ("pecaId") REFERENCES "AsanaPeca"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsanaSincronia" ADD CONSTRAINT "AsanaSincronia_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

