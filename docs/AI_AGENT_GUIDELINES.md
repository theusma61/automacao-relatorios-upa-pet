# Guia de Engenharia para Agentes de IA e Desenvolvedores

> Leia este guia antes de planejar ou alterar código na plataforma **Vetaro** (`vet-ultrasound-automation`). Ele reúne os invariantes clínicos/arquiteturais, playbooks e armadilhas conhecidas do projeto.

---

## 1. Invariantes do Sistema

1. **Integridade da Diagramação de Documentos:**
   - No padrão default da UPA PET (`modoTemplate !== 'clonado_pdf'`) e em relatórios cirúrgicos (`motor_cirurgia.js`), o laudo textual/relatório principal deve caber em **1 página A4** até a assinatura, iniciando as imagens na **Página 2**.
   - Quando `modoTemplate === 'clonado_pdf'`, respeitar o layout, margens, paginação e ativos visuais extraídos para o profissional (`ConfiguracaoLayout` / `PerfilLaudo`).
2. **Ordem Anatômica e Anti-Regressão Clínica:**
   - Manter a sequência canônica de 1 a 20 como fallback padrão (`ORDEM_ORGAOS_PADRAO_VETARO`), respeitando `ordemOrgaos` quando configurada no perfil do médico.
   - Nunca enviar frases prontas de normalidade na Etapa 1 (`construirPromptAuditoriaVisual`), para evitar viés de ancoragem em normalidade.
   - Preservar os validadores determinísticos de 0 tokens: [`referencias_biometricas.js`](../src/ai/referencias_biometricas.js) (pós-Etapa 1) e [`auditor_coerencia.js`](../src/ai/auditor_coerencia.js) (pós-Etapa 2).
3. **Isolamento Multi-Tenant e RBAC:**
   - Toda consulta ou mutação em `ExameLaudo`, `RelatorioCirurgico`, `ConfiguracaoLayout`, `PerfilLaudo`, `PerfilCirurgico`, `TemplateFraseOrgao`, `PreferenciaAprendidaLaudo`, `ClinicaParceira` e `Assinatura` deve filtrar/validar pelo `usuarioId` autenticado.
   - Rotas de geração médica devem continuar protegidas por `exigirAutenticacao` e `exigirPermissao(...)`.
   - Nunca enfraquecer a trava dupla fail-closed de `isAmbienteLocalSeguro()` (`ALLOW_LOCAL_AI_MOCK=true` + `APP_BASE_URL` e `Host` estritamente locais).
4. **Design System Vetaro (`GEMINI.md`):**
   - Toda mudança em `frontend/` deve seguir estritamente [`GEMINI.md`](../GEMINI.md): direção *Clínico / Editorial Limpo*, Modo Claro (*Papel Clínico*) como padrão, tokens `--vetaro-*`, tipografia `Newsreader` + `Inter` + `JetBrains Mono` e zero elementos proibidos (glows, `Sparkles`, bolinhas macOS, etc.).

---

## 2. Playbooks de Extensão

### 2.1. Adicionar ou Editar Modelos Cirúrgicos Globais
1. Adicione/edite o arquivo JSON em `modelos_cirurgicos/<slug>.json` seguindo o schema descrito em [DATA_MODELS_AND_SCHEMAS.md](./DATA_MODELS_AND_SCHEMAS.md).
2. No boot do servidor (ou via `npm run db:seed`), `syncModelosDoJson()` sincroniza os modelos globais para a tabela `modelos_cirurgicos` no PostgreSQL. Modelos privados de usuários usam IDs prefixados por `${usuarioId}__${slug}`.

### 2.2. Ajustar Critérios Semiológicos ou Pipeline de Ultrassom
1. Critérios textuais e valores de corte para o prompt ficam em `obterGuiaSemiologiaUltrassom()` dentro de [`src/ai/analisador_ia.js`](../src/ai/analisador_ia.js).
2. Limiares numéricos determinísticos ficam em `REFERENCIAS_BIOMETRICAS` dentro de [`src/ai/referencias_biometricas.js`](../src/ai/referencias_biometricas.js).
3. Consulte [FLUXO_PROMPT_LAUDO_ULTRASSOM.md](./FLUXO_PROMPT_LAUDO_ULTRASSOM.md) antes de alterar a lógica entre Etapa 1 e Etapa 2.

### 2.3. Alterar o Banco de Dados (Prisma + PostgreSQL)
1. Edite [`prisma/schema.prisma`](../prisma/schema.prisma) e crie a migration via `npm run db:migrate:dev`.
2. Se a mudança precisar de proteção idempotente adicional no boot do container, avalie também [`scripts/ensure-schema.js`](../scripts/ensure-schema.js).

### 2.4. Criar Modais e Componentes no Frontend
- Modais em tela cheia ou overlays sobre containers com `overflow`/`transform` devem usar `createPortal(..., document.body)` para evitar deslocamento no topo/viewport.

---

## 3. Armadilhas Comuns (Gotchas)

- **`p-queue@6.6.2` fixado para CommonJS:** o projeto backend usa `"type": "commonjs"`. Não atualize `p-queue` para 7+/8+/9+, pois quebrará `require('p-queue')` com `ERR_REQUIRE_ESM`.
- **Contrato `snake_case` em `gerenciador_layout.js`:** consumidores (`motor_laudo.js`, `gerar_docx.js`, `validation.js`, frontend e testes) esperam campos em `snake_case` (`font_family`, `font_size_body`, `cor_primaria`, etc.). Preserve o mapeamento em `gerenciador_layout.js`.
- **Unidades DOCX (`twips`) vs CSS:** na biblioteca `docx`, espaçamentos usam twips (`150` twips = `7.5pt`). Mudanças bruscas podem quebrar a página única do Word.
- **Concorrência de PDF e SSRF:** [`compilador_pdf.js`](../src/documents/compilador_pdf.js) mantém `PDF_CONCURRENCY=1` por padrão para evitar OOM em VPS e bloqueia requisições externas no Puppeteer; não desative esses controles.
- **Stripe e Concorrência de Cotas:** mantenha `StripeWebhookEvent` para idempotência de webhooks e preserve `reservarSlotCotaUltrassom` / `liberarSlotCotaUltrassom` para evitar bypass de cota por requisições simultâneas (TOCTOU).
- **Limpeza de Arquivos Temporários:** sempre remova arquivos temporários de upload/compilação dentro de blocos `finally`.

---

## 4. Checklist de Verificação Pré-Commit

1. `npm test` (toda a suíte Jest em `tests/` deve passar).
2. `npm run lint` (ESLint sem erros).
3. `npm --prefix frontend run build` (quando houver alterações em `frontend/`).
4. Conferir que nenhuma migração pendente, `.env` real, log ou arquivo temporário de teste entrou no `git status`.
