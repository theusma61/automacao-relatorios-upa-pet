-- Adiciona coluna tutor_nome em relatorios_cirurgicos e índices de busca para o módulo Histórico
ALTER TABLE "relatorios_cirurgicos" ADD COLUMN IF NOT EXISTS "tutor_nome" TEXT;

-- Backfill seguro de tutor_nome para relatórios cirúrgicos antigos que armazenavam o tutor no JSON
UPDATE "relatorios_cirurgicos"
SET "tutor_nome" = NULLIF(BTRIM(COALESCE(
  "dados_cirurgia"->>'tutorNome',
  "dados_cirurgia"->>'tutor',
  "dados_cirurgia"->>'nomeTutor',
  "dados_cirurgia"->>'proprietario',
  "dados_cirurgia"->'paciente'->>'tutor'
)), '')
WHERE "tutor_nome" IS NULL AND "dados_cirurgia" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "exames_laudos_tutor_nome_idx" ON "exames_laudos"("tutor_nome");
CREATE INDEX IF NOT EXISTS "relatorios_cirurgicos_tutor_nome_idx" ON "relatorios_cirurgicos"("tutor_nome");
