-- CreateTable: Dicionário de Frases / Templates por Órgão (por usuário)
CREATE TABLE IF NOT EXISTS "templates_frases_orgao" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "orgao" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "categoria" TEXT NOT NULL DEFAULT 'ALTERACAO',
    "texto" TEXT NOT NULL,
    "diag_dif" TEXT,
    "modo_insercao" TEXT NOT NULL DEFAULT 'SUBSTITUIR',
    "origem" TEXT NOT NULL DEFAULT 'MANUAL',
    "vezes_usado" INTEGER NOT NULL DEFAULT 0,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "templates_frases_orgao_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "templates_frases_orgao_usuario_id_idx" ON "templates_frases_orgao"("usuario_id");
CREATE INDEX IF NOT EXISTS "templates_frases_orgao_usuario_id_orgao_idx" ON "templates_frases_orgao"("usuario_id", "orgao");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'templates_frases_orgao_usuario_id_fkey'
    ) THEN
        ALTER TABLE "templates_frases_orgao"
        ADD CONSTRAINT "templates_frases_orgao_usuario_id_fkey"
        FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
