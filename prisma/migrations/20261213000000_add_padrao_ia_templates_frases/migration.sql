-- AlterTable: Adiciona flag padrao_ia em templates_frases_orgao para unificar frase de normalidade padrão da IA
ALTER TABLE "templates_frases_orgao"
  ADD COLUMN IF NOT EXISTS "padrao_ia" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "templates_frases_orgao_usuario_id_orgao_padrao_ia_idx"
  ON "templates_frases_orgao"("usuario_id", "orgao", "padrao_ia");
