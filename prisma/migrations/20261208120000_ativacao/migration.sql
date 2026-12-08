-- CreateTable
CREATE TABLE "AtivEvento" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cidade" TEXT NOT NULL DEFAULT '',
    "uf" TEXT NOT NULL DEFAULT '',
    "inicio" TIMESTAMP(3),
    "fim" TIMESTAMP(3),
    "orcamentoCentavos" INTEGER,
    "projectId" TEXT,
    "exemplo" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AtivEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivMarca" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "contato" TEXT NOT NULL DEFAULT '',
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "exemplo" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtivMarca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivPromotora" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL DEFAULT '',
    "cidade" TEXT NOT NULL DEFAULT '',
    "cacheCentavos" INTEGER,
    "observacao" TEXT NOT NULL DEFAULT '',
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "exemplo" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtivPromotora_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivAcao" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "eventoId" TEXT,
    "marcaId" TEXT,
    "local" TEXT NOT NULL DEFAULT '',
    "cidade" TEXT NOT NULL DEFAULT '',
    "uf" TEXT NOT NULL DEFAULT '',
    "data" TIMESTAMP(3) NOT NULL,
    "inicio" TEXT,
    "fim" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "situacao" TEXT NOT NULL DEFAULT 'rascunho',
    "publicoEstimado" INTEGER,
    "publicoReal" INTEGER,
    "metaAbordagens" INTEGER,
    "investimentoCentavos" INTEGER,
    "descricao" TEXT NOT NULL DEFAULT '',
    "responsavelId" TEXT,
    "criadoPor" TEXT,
    "exemplo" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AtivAcao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivEscala" (
    "id" TEXT NOT NULL,
    "acaoId" TEXT NOT NULL,
    "promotoraId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "cacheCentavos" INTEGER,
    "checkinEm" TIMESTAMP(3),
    "checkinLat" DOUBLE PRECISION,
    "checkinLng" DOUBLE PRECISION,
    "checkinPrecisao" DOUBLE PRECISION,
    "checkoutEm" TIMESTAMP(3),
    "abordagens" INTEGER NOT NULL DEFAULT 0,
    "amostras" INTEGER NOT NULL DEFAULT 0,
    "vendas" INTEGER NOT NULL DEFAULT 0,
    "leads" INTEGER NOT NULL DEFAULT 0,
    "aceitacao" INTEGER,
    "observacao" TEXT NOT NULL DEFAULT '',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AtivEscala_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivFoto" (
    "id" TEXT NOT NULL,
    "escalaId" TEXT NOT NULL,
    "etapa" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtivFoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivOcorrencia" (
    "id" TEXT NOT NULL,
    "escalaId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "texto" TEXT NOT NULL DEFAULT '',
    "tratadaEm" TIMESTAMP(3),
    "tratadaPor" TEXT,
    "resposta" TEXT NOT NULL DEFAULT '',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtivOcorrencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivLancamento" (
    "id" TEXT NOT NULL,
    "acaoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "documento" TEXT NOT NULL DEFAULT '',
    "descricao" TEXT NOT NULL DEFAULT '',
    "criadoPor" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtivLancamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtivHistorico" (
    "id" TEXT NOT NULL,
    "acaoId" TEXT NOT NULL,
    "quem" TEXT NOT NULL,
    "oque" TEXT NOT NULL,
    "de" TEXT,
    "para" TEXT,
    "nota" TEXT NOT NULL DEFAULT '',
    "em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtivHistorico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AtivAcao_data_idx" ON "AtivAcao"("data");

-- CreateIndex
CREATE INDEX "AtivAcao_situacao_idx" ON "AtivAcao"("situacao");

-- CreateIndex
CREATE UNIQUE INDEX "AtivEscala_token_key" ON "AtivEscala"("token");

-- CreateIndex
CREATE UNIQUE INDEX "AtivEscala_acaoId_promotoraId_key" ON "AtivEscala"("acaoId", "promotoraId");

-- CreateIndex
CREATE INDEX "AtivFoto_escalaId_idx" ON "AtivFoto"("escalaId");

-- CreateIndex
CREATE INDEX "AtivOcorrencia_escalaId_idx" ON "AtivOcorrencia"("escalaId");

-- CreateIndex
CREATE INDEX "AtivLancamento_acaoId_idx" ON "AtivLancamento"("acaoId");

-- CreateIndex
CREATE INDEX "AtivHistorico_acaoId_em_idx" ON "AtivHistorico"("acaoId", "em");

-- AddForeignKey
ALTER TABLE "AtivEvento" ADD CONSTRAINT "AtivEvento_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivAcao" ADD CONSTRAINT "AtivAcao_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "AtivEvento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivAcao" ADD CONSTRAINT "AtivAcao_marcaId_fkey" FOREIGN KEY ("marcaId") REFERENCES "AtivMarca"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivAcao" ADD CONSTRAINT "AtivAcao_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivEscala" ADD CONSTRAINT "AtivEscala_acaoId_fkey" FOREIGN KEY ("acaoId") REFERENCES "AtivAcao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivEscala" ADD CONSTRAINT "AtivEscala_promotoraId_fkey" FOREIGN KEY ("promotoraId") REFERENCES "AtivPromotora"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivFoto" ADD CONSTRAINT "AtivFoto_escalaId_fkey" FOREIGN KEY ("escalaId") REFERENCES "AtivEscala"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivOcorrencia" ADD CONSTRAINT "AtivOcorrencia_escalaId_fkey" FOREIGN KEY ("escalaId") REFERENCES "AtivEscala"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivLancamento" ADD CONSTRAINT "AtivLancamento_acaoId_fkey" FOREIGN KEY ("acaoId") REFERENCES "AtivAcao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtivHistorico" ADD CONSTRAINT "AtivHistorico_acaoId_fkey" FOREIGN KEY ("acaoId") REFERENCES "AtivAcao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

