-- CreateTable: Preferências Aprendidas pelo Diff de Edições (por usuário)
CREATE TABLE IF NOT EXISTS "preferencias_aprendidas_laudo" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "chave_padrao" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "subtipo" TEXT NOT NULL,
    "orgao" TEXT NOT NULL DEFAULT 'GERAL',
    "padrao_antes" TEXT,
    "padrao_depois" TEXT,
    "instrucao_prompt" TEXT NOT NULL,
    "instrucao_custom" TEXT,
    "ocorrencias" INTEGER NOT NULL DEFAULT 1,
    "limiar_ativacao" INTEGER NOT NULL DEFAULT 3,
    "jobs_evidencia" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "exemplos_json" JSONB,
    "status" TEXT NOT NULL DEFAULT 'EM_OBSERVACAO',
    "status_manual" BOOLEAN NOT NULL DEFAULT false,
    "ativada_em" TIMESTAMP(3),
    "ultima_ocorrencia_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "preferencias_aprendidas_laudo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "preferencias_aprendidas_laudo_usuario_id_chave_padrao_key" ON "preferencias_aprendidas_laudo"("usuario_id", "chave_padrao");
CREATE INDEX IF NOT EXISTS "preferencias_aprendidas_laudo_usuario_id_idx" ON "preferencias_aprendidas_laudo"("usuario_id");
CREATE INDEX IF NOT EXISTS "preferencias_aprendidas_laudo_usuario_id_status_idx" ON "preferencias_aprendidas_laudo"("usuario_id", "status");
CREATE INDEX IF NOT EXISTS "preferencias_aprendidas_laudo_usuario_id_orgao_idx" ON "preferencias_aprendidas_laudo"("usuario_id", "orgao");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'preferencias_aprendidas_laudo_usuario_id_fkey'
    ) THEN
        ALTER TABLE "preferencias_aprendidas_laudo"
        ADD CONSTRAINT "preferencias_aprendidas_laudo_usuario_id_fkey"
        FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
