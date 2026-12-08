-- Dados de pagamento da equipe de campo (Pix, titular, CPF/CNPJ, banco).
ALTER TABLE "AtivPromotora" ADD COLUMN "pixTipo" TEXT NOT NULL DEFAULT '',
ADD COLUMN "pixChave" TEXT NOT NULL DEFAULT '',
ADD COLUMN "titular" TEXT NOT NULL DEFAULT '',
ADD COLUMN "documento" TEXT NOT NULL DEFAULT '',
ADD COLUMN "banco" TEXT NOT NULL DEFAULT '',
ADD COLUMN "agencia" TEXT NOT NULL DEFAULT '',
ADD COLUMN "conta" TEXT NOT NULL DEFAULT '',
ADD COLUMN "pagamentoEm" TIMESTAMP(3),
ADD COLUMN "pagamentoPor" TEXT;
