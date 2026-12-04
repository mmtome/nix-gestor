-- CreateTable
CREATE TABLE "Equipamento" (
    "id" TEXT NOT NULL,
    "numero" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "especificacao" TEXT NOT NULL DEFAULT '',
    "fotoKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Equipamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Emprestimo" (
    "id" TEXT NOT NULL,
    "equipamentoId" TEXT NOT NULL,
    "pessoa" TEXT NOT NULL,
    "retiradaEm" TIMESTAMP(3) NOT NULL,
    "previstaEm" TIMESTAMP(3),
    "devolvidoEm" TIMESTAMP(3),
    "observacao" TEXT NOT NULL DEFAULT '',
    "obsDevolucao" TEXT NOT NULL DEFAULT '',
    "registradoPor" TEXT,
    "devolucaoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Emprestimo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Equipamento_numero_key" ON "Equipamento"("numero");

-- CreateIndex
CREATE INDEX "Emprestimo_equipamentoId_devolvidoEm_idx" ON "Emprestimo"("equipamentoId", "devolvidoEm");

-- CreateIndex
CREATE INDEX "Emprestimo_retiradaEm_idx" ON "Emprestimo"("retiradaEm");

-- AddForeignKey
ALTER TABLE "Emprestimo" ADD CONSTRAINT "Emprestimo_equipamentoId_fkey" FOREIGN KEY ("equipamentoId") REFERENCES "Equipamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Inventário da NIX em 03/12/2026 (ACERVO NIX - Página1.pdf), na ordem da lista.
-- Corrigidos só dois erros de digitação: "Wacon" → Wacom e "UBS-C" → USB-C.
INSERT INTO "Equipamento" ("id", "numero", "nome", "especificacao", "updatedAt") VALUES
  (gen_random_uuid()::text,  1, 'Ring Light', 'Tamanho pequeno; Luz branca', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  2, 'Ring Light', 'Tamanho médio; Luz branca e amarela; Na caixa', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  3, 'Ring Light', 'Tamanho médio; Luz branca e amarela; Sem caixa', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  4, 'LED', 'Branco e azul; Luz azul', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  5, 'Lente', 'Para mobile; Caixinha transparente; Altera iluminação', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  6, 'Mesa digitalizadora Wacom', 'Na caixa', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  7, 'Microfone KAIDI', 'Tipo-C', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  8, 'Régua de tomadas', 'Preta; 6 tomadas', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text,  9, 'Tripé de mesa', 'Pequeno; Horizontal', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 10, 'Adaptador para tomada', '3 unidades', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 11, 'Fonte para luz YONGNUO', 'Cabo conector tipo pino', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 12, 'Cage para celular', 'Marca Ulanzi; Metal', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 13, 'Microfone SYNCO', '2 microfones; Cabo USB para Tipo-C; P2 para celular; P2 para câmera', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 14, 'Luz LED', 'LUCACELL; A pilhas', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 15, 'Tripé de mesa', 'Pequeno; Kipling; Possui adaptador para ring light', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 16, 'Microfone BOYA', 'Tipo lapela', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 17, 'Abafador', 'Para microfone BOYA', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 18, 'Lentes', 'Caixinha preta com zíper vermelho; 9 lentes', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 19, 'Luz YONGNUO', 'Bastão de luz sem bateria; Funciona apenas com a fonte', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 20, 'Microfone HOLLYLAND', 'Estojo preto com case para carregar os microfones', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 21, 'Luz LUXCEO', 'Bastão de led', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 22, 'Luz LUXCEO', 'Bastão de led', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 23, 'Carregador LUXCEO', 'USB para USB-C', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 24, 'Controle da luz LUXCEO', 'Controle mini', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 25, 'Power bank INOVA', 'Carregador portátil', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 26, 'Power bank ANJGG', 'Carregador portátil', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 27, 'Cabo Power bank ANJGG', 'USB para USB-C', CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 28, 'Tripé grande', '3 unidades; Todos dentro da capa', CURRENT_TIMESTAMP);

-- Os números acima foram escritos à mão: o próximo item novo é o Nº 29.
SELECT setval(pg_get_serial_sequence('"Equipamento"', 'numero'), 28);
