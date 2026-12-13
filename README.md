# Vetaro — Plataforma de Laudos Ultrassonográficos e Relatórios Cirúrgicos Veterinários

**Versão:** `2.1.2` (`vet-ultrasound-automation`)

A **Vetaro** é uma plataforma SaaS multi-tenant para médicos veterinários e clínicas, construída originalmente a partir do padrão clínico da **UPA PET (Dra. Camila Bastos — CRMV/MG 22904)**. O sistema automatiza a análise, revisão, diagramação e entrega de **Laudos de Ultrassonografia Abdominal** e **Relatórios Cirúrgicos** utilizando inteligência artificial (**Google Gemini**), validações determinísticas de biometria e coerência, geração de documentos em **PDF** e **Word (`.docx`)**, gestão financeira para ultrassonografistas volantes e aprendizado contínuo a partir das edições do profissional.

---

## Principais Funcionalidades

### 1. Ultrassonografia Abdominal com IA e Auditoria Clínica
- **Triagem e Pré-seleção Interativa (`POST /api/ultrassom/triagem`):** classifica previamente as capturas de ultrassom (órgão, sigla, medida visível e qualidade), com tour interativo de onboarding na pré-seleção.
- **Análise Multimodal com Google Gemini (`src/ai/analisador_ia.js`):** extrai medidas de calipers, redige achados por órgão, sugere diagnósticos diferenciais (`DIAG DIF.:`) e aceita **áudio clínico auxiliar** gravado pelo veterinário.
- **Validador Biométrico Determinístico (`src/ai/referencias_biometricas.js` — 0 tokens):** cruza espécie (`canina` / `felina`), órgão/sigla e medidas reais em `cm`/`mm` contra referências semiológicas conservadoras para sinalizar achados limítrofes ou alterados antes da redação final.
- **Auditoria de Coerência Interna (`src/ai/auditor_coerencia.js` — 0 tokens):** verifica consistência entre sexo e órgãos reprodutivos, histórico de castração, lateralidade renal (`RE` × `RD`) e cobertura das considerações finais para órgãos alterados.
- **Preview A4 ao Vivo e Recompilação:** edição estruturada dos campos no portal com visualização HTML em tempo real (`LiveA4HtmlPreview`) e compilação de **PDF** (Puppeteer/Chromium) e **DOCX** (`docx`) com grade de imagens organizada na ordem anatômica canônica.

### 2. Relatórios Cirúrgicos
- **Múltiplos Formatos de Entrada:** aceita fichas em `.docx`, `.pages`, `.txt`, áudios ditados pelo cirurgião (`.m4a`, `.mp3`, `.wav`, `.ogg`, `.opus`) e fotos intraoperatórias opcionais.
- **Biblioteca de Modelos Cirúrgicos (`modelos_cirurgicos/`):** 14 modelos globais pré-cadastrados com suporte a clonagem, personalização por usuário e extração automática de novos modelos a partir de relatórios existentes (`POST /api/modelos-cirurgicos/extrair-de-relatorio`).

### 3. Meus Padrões, Dicionário de Frases e Aprendizado Contínuo
- **Clonagem Visual e Textual (`PerfilLaudo` / `PerfilCirurgico`):** importação de 1 a 10 PDFs reais do veterinário para extrair layout (cabeçalho, rodapé, paleta, tipografia e assinatura), ordem preferida dos órgãos, estilo de conclusão e vocabulário.
- **Dicionário de Frases por Órgão (`TemplateFraseOrgao`):** biblioteca de frases categorizadas (`NORMAL`, `ALTERACAO`, `OBSERVACAO`) com flag unificada **`Padrão IA`** (aplicada como frase padrão de normalidade na geração), criação em lote e extração a partir de PDFs ou do histórico.
- **Aprendizado Contínuo por Diff de Edições (`src/services/aprendizado_continuo.js`):** compara o laudo gerado originalmente pela IA contra as edições salvas pelo veterinário (terminologia, `DIAG DIF.:`, descrições). Ao atingir o limiar de ocorrências em exames distintos (padrão: `3`), promove automaticamente a preferência para `ATIVA` no prompt (gerenciável pelos status `EM_OBSERVACAO`, `ATIVA`, `PAUSADA` e `IGNORADA`).

### 4. Entrega Inteligente
- **Link Público e QR Code:** geração de token único (`/l/:token` e `/l/:token/pdf`), ativação/desativação do link e opção de QR Code no rodapé do documento.
- **Resumo para o Tutor e WhatsApp:** geração assistida por IA de resumo em linguagem acessível para o tutor, envio direto para WhatsApp e contabilização de visualizações (`primeiraVisualizacaoEm`, `ultimaVisualizacaoEm`, `visualizacoes`).

### 5. Modo Volante e Gestão Financeira
- **Clínicas Parceiras (`ClinicaParceira`):** cadastro de valores padrão para ultrassom e cirurgia, percentual de repasse, dia de fechamento e opção de usar identidade visual própria da clínica parceira no documento emitido.
- **Controle Financeiro (`src/services/servico_volante.js`):** painel de lançamentos, status de pagamento e repasse, quitação em lote por clínica, geração de extrato em PDF e exportação CSV.

### 6. SaaS Multi-Tenant, Assinaturas, Segurança e Design System
- **Autenticação e RBAC:** login via **Google SSO**, sessão em **JWT** com cookie HTTP-only e controle de acesso por papel (`admin`, `veterinario`, `assistente`).
- **Assinaturas e Cotas via Stripe:** planos `GRATUITO` (5 laudos/mês), `SOLO` (40 laudos/mês), `PRO` (150 laudos/mês) e `CLINICA` (350 laudos/mês), com Checkout, Customer Portal e webhooks idempotentes (`StripeWebhookEvent`).
- **Segurança, Observabilidade e SEO:** `helmet`, `express-rate-limit`, validação de entrada com `zod`, logs estruturados com `pino`, rotas públicas indexáveis (`/sitemap.xml`, `/robots.txt`, `/llms.txt`) e interface React seguindo o Design System **Clínico / Editorial Limpo** descrito em [`GEMINI.md`](./GEMINI.md) (Modo Claro *Papel Clínico* e Modo Escuro *Sala de Exame*).

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Backend** | Node.js 20, Express 5, Prisma ORM (`@prisma/client` 5), PostgreSQL 16, Zod, Helmet, Express Rate Limit, Pino, Multer, Redis |
| **Frontend** | React 18, Vite 6, Tailwind CSS 3, Lucide React (`frontend/`) |
| **Inteligência Artificial** | `@google/generative-ai` (modelos Gemini com fallback automático) + validadores determinísticos locais (0 tokens) |
| **Geração e Leitura de Documentos** | Puppeteer / Chromium (PDF), `docx` (Word), `jszip`, `qrcode`, `poppler-utils` (extração de ativos em PDF) |
| **Autenticação e Pagamentos** | `google-auth-library` (Google SSO), `jsonwebtoken`, `stripe` |
| **Testes e Lint** | Jest 29, Supertest, ESLint 9 |
| **Infraestrutura e CI/CD** | Docker, Docker Compose, Nginx, GitHub Actions (`.github/workflows/deploy.yml`) |

---

## Estrutura do Projeto

```text
vet-ultrasound-automation/
├── servidor_web.js                # Entrypoint raiz (inicia src/server.js)
├── Dockerfile                     # Imagem Node 20 Bookworm Slim + Chromium + Poppler
├── docker-compose.yml             # Orquestração PostgreSQL 16 + App
├── GEMINI.md                      # Regras do Design System Vetaro (Clínico / Editorial)
├── prisma/
│   ├── schema.prisma              # Modelos multi-tenant PostgreSQL
│   └── migrations/                # Histórico de migrations Prisma
├── src/
│   ├── server.js                  # API Express, rotas SaaS, auth, Stripe, entregas e SEO
│   ├── ai/                        # Análise multimodal, biometria, auditoria e clonagem
│   ├── config/                    # Prisma client, logger Pino, paths e schemas Zod
│   ├── documents/                 # Motores de laudo/cirurgia, HTML A4, PDF e DOCX
│   ├── services/                  # Assinaturas, Stripe, volante, histórico, templates e aprendizado
│   └── workers/                   # monitor_exames.js (worker opcional de pasta local)
├── frontend/
│   ├── vite.config.js             # Proxy local para API na porta 3000
│   └── src/                       # Aplicação React (páginas, modais, contextos, API client)
├── modelos_cirurgicos/            # 14 modelos cirúrgicos globais em JSON
├── scripts/                       # Deploy VPS, ensure-schema, backup, seed Stripe, migração SQLite->PG
├── tests/                         # 24 suítes de testes automatizados (Jest + Supertest)
├── docs/                          # Documentação técnica e de arquitetura
└── .github/workflows/deploy.yml   # Pipeline CI/CD (testes, build frontend e deploy SSH na VPS)
```

---

## Pré-requisitos e Instalação Local

### Pré-requisitos
- **Node.js** 20+
- **PostgreSQL** 16+ (local ou via Docker)
- **Chromium / Google Chrome / Microsoft Edge** (para renderização de PDFs via Puppeteer)
- Credenciais de API: **Google Gemini (`GEMINI_API_KEY`)** e **Google OAuth (`GOOGLE_CLIENT_ID`)**; **Stripe** opcional para fluxos de cobrança

### Passo a Passo

1. **Clonar o repositório e instalar dependências:**
   ```bash
   git clone https://github.com/theusma61/automacao-relatorios-upa-pet.git
   cd vet-ultrasound-automation
   npm install
   npm --prefix frontend install
   ```

2. **Configurar variáveis de ambiente:**
   Copie `.env.example` para `.env` e preencha os valores necessários:
   ```bash
   cp .env.example .env
   ```

   | Variável | Descrição |
   | :--- | :--- |
   | `PORT` | Porta HTTP do servidor Express (padrão: `3000`) |
   | `APP_BASE_URL` | URL pública da aplicação (ex.: `http://localhost:3000` ou `https://vetaro.com.br`) |
   | `DATABASE_URL` | String de conexão PostgreSQL para o Prisma |
   | `JWT_SECRET` | Segredo utilizado para assinar tokens de sessão JWT |
   | `GEMINI_API_KEY` | Chave principal da API Google Gemini |
   | `GEMINI_API_KEY_PAID` | Chave paga opcional para roteamento prioritário |
   | `GEMINI_USE_HYDROGEN_PAID` | Controla uso da rota paga (`true`/`false`) |
   | `GOOGLE_CLIENT_ID` | Client ID OAuth 2.0 para Google SSO |
   | `ADMIN_EMAILS` / `VET_EMAILS` | Listas opcionais (separadas por vírgula) de e-mails pré-autorizados |
   | `UPLOAD_PERSISTENT_DIR` / `OUTPUT_PERSISTENT_DIR` | Diretórios persistentes de uploads e documentos gerados |
   | `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Credenciais Stripe e segredo de assinatura do webhook (`/api/stripe/webhook`) |
   | `STRIPE_PRICE_SOLO_MENSAL`, `STRIPE_PRICE_SOLO_ANUAL`, `STRIPE_PRICE_PRO_MENSAL`, `STRIPE_PRICE_PRO_ANUAL`, `STRIPE_PRICE_CLINICA_MENSAL`, `STRIPE_PRICE_CLINICA_ANUAL` | IDs `price_...` dos planos no Stripe |
   | `ALLOW_LOCAL_AI_MOCK` | Opcional (`true` apenas em `localhost`): habilita modo de simulação local com 0 tokens Gemini (protegido por trava dupla fail-closed) |

3. **Preparar o banco de dados (Prisma):**
   ```bash
   npm run db:generate
   npm run db:migrate:dev
   npm run db:seed
   ```

4. **Executar em ambiente de desenvolvimento:**
   Em dois terminais separados:
   ```bash
   # Terminal 1 — Backend Express (porta 3000)
   npm start

   # Terminal 2 — Frontend Vite + React (porta 5173, com proxy para localhost:3000)
   npm run dev:frontend
   ```

5. **Build de produção do frontend:**
   ```bash
   npm run build:frontend
   ```
   O Express serve automaticamente os arquivos estáticos compilados em `frontend/dist/`.

### Execução com Docker Compose
```bash
docker compose up -d --build
```
O `docker-compose.yml` sobe os serviços `postgres` (`postgres:16-alpine`) e `app`, executando na inicialização:
`npx prisma migrate deploy && node scripts/ensure-schema.js && node servidor_web.js`.

---

## Scripts Disponíveis (`package.json`)

| Script | Comando | Finalidade |
| :--- | :--- | :--- |
| `npm start` / `npm run start:web` | `node servidor_web.js` | Inicia o servidor web e API Vetaro |
| `npm run start:monitor` | `node src/workers/monitor_exames.js` | Inicia o worker opcional de monitoramento de pastas locais |
| `npm run dev:frontend` | `npm --prefix frontend run dev` | Sobe o servidor de desenvolvimento Vite (React) |
| `npm run build:frontend` | `npm --prefix frontend install --include=dev && npm --prefix frontend run build` | Instala dependências do frontend e gera `frontend/dist` |
| `npm test` | `jest --coverage` | Executa toda a suíte de testes com cobertura |
| `npm run test:watch` | `jest --watch` | Executa testes em modo watch |
| `npm run test:ci` | `jest --ci --coverage --maxWorkers=2` | Execução usada no pipeline de CI |
| `npm run lint` | `eslint src servidor_web.js scripts --ext .js` | Análise estática ESLint |
| `npm run db:generate` | `npx prisma generate` | Gera o Prisma Client |
| `npm run db:migrate:dev` | `npx prisma migrate dev` | Cria/aplica migrations em desenvolvimento |
| `npm run db:migrate:deploy` | `npx prisma migrate deploy` | Aplica migrations pendentes em produção |
| `npm run db:migrate:sqlite-to-pg` | `node scripts/migrate-sqlite-to-postgres.js` | Script utilitário de migração SQLite para PostgreSQL |
| `npm run db:seed` | `node src/services/seed.js` | Popula dados iniciais (modelos globais e registros base) |
| `npm run stripe:setup` | `node scripts/setup-stripe-products.js` | Cria produtos e preços dos planos no Stripe |

---

## Testes e Qualidade

```bash
npm test
npm run lint
```

A suíte em `tests/` reúne **24 arquivos de teste** (Jest + Supertest) cobrindo:
- Multi-tenancy PostgreSQL/Prisma, cotas e gerenciador de assinaturas
- Triagem de imagens de ultrassom, áudio auxiliar, validador biométrico e auditoria de coerência
- Aprendizado contínuo pelo diff de edições e dicionário de frases com flag `Padrão IA`
- Clonagem visual/textual de laudos, perfil personalizado, layout e extração de modelos cirúrgicos
- Preview HTML ao vivo, auto-fit de laudo textual, compilação e recompilação de PDF/DOCX
- Entrega inteligente (links públicos e compartilhamento), modo volante/financeiro, sanitização de paciente e rotas de SEO

---

## Deploy e CI/CD

O workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) é disparado a cada push na branch `main` (ou manualmente via `workflow_dispatch`) e executa:
1. Instalação de dependências backend + navegador Chromium do Puppeteer.
2. Build do frontend React/Vite (`frontend/dist`).
3. Execução da suíte de testes (`npm run test:ci`).
4. Sincronização dos artefatos para a VPS via SSH/SCP e execução de [`scripts/deploy-vps.sh`](./scripts/deploy-vps.sh) (configuração de upload no Nginx, rebuild/restart dos containers Docker e migrations).

**Secrets necessários no GitHub Actions:** `VPS_HOST`, `VPS_SSH_KEY`, `VPS_USER` (opcional, padrão `root`) e `VPS_PORT` (opcional, padrão `22`).  
Scripts auxiliares de operação disponíveis em `scripts/`: [`backup_upa_pet.sh`](./scripts/backup_upa_pet.sh) e [`setup-stripe-products.js`](./scripts/setup-stripe-products.js).

---

## Worker Local de Monitoramento de Pastas (Opcional)

Para ambientes Windows/locais sincronizados com Google Drive, o projeto mantém o daemon opcional em `src/workers/monitor_exames.js`:

```bash
npm run start:monitor
```

- Monitora `WATCH_DIR` (ou `pastaMonitorada` definida em `config.json`) com as subpastas `Ultrassom/` e `Cirurgias/` usando `GEMINI_API_KEY` (ou `geminiApiKey` em `config.json`).
- Aguarda **25 segundos** de estabilização de upload antes de processar cada pasta.
- Suporta arquivos-gatilho na pasta do exame: `pronto.txt` / `ok.txt` (processamento imediato) e `reprocessar.txt` (força nova geração).

---

## Biblioteca de Modelos Cirúrgicos (`modelos_cirurgicos/`)

1. `celiotomia_exploratoria.json` — Celiotomia exploratória de urgência
2. `cistotomia_cistolitotomia.json` — Cistotomia exploratória com cistolitotomia
3. `cistotomia_penectomia.json` — Cistotomia associada à penectomia
4. `enucleacao_total.json` — Enucleação total
5. `exerese_nodulos_cutaneos.json` — Exérese cirúrgica de nódulos cutâneos e/ou subcutâneos
6. `mastectomia_oncologica.json` — Mastectomia para ressecção de neoplasia mamária
7. `orquiectomia_aberta.json` — Orquiectomia aberta (Castração Macho)
8. `orquiectomia_eletiva_caes_gatos.json` — Orquiectomia bilateral eletiva (Caninos e Felinos)
9. `osh_eletiva.json` — Ovariohisterectomia eletiva (Castração Fêmea)
10. `osh_eletiva_detalhada.json` — Ovariossalpingohisterectomia eletiva (Protocolo Completo)
11. `osh_piometra.json` — Ovariohisterectomia terapêutica (Piometra)
12. `osh_piometra_completa.json` — Ovariossalpingohisterectomia terapêutica para piometra (Protocolo Completo)
13. `osh_piometra_rompida.json` — Ovariohisterectomia terapêutica (Piometra Rompida / Peritonite)
14. `penectomia_uretrostomia.json` — Penectomia com uretrostomia

---

## Documentação Técnica

- [`GEMINI.md`](./GEMINI.md) — Regras de Design System & Direção Visual da Vetaro
- [`docs/README.md`](./docs/README.md) — Índice geral da documentação técnica
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — Arquitetura do sistema e fluxo de dados
- [`docs/BUSINESS_RULES.md`](./docs/BUSINESS_RULES.md) — Regras de negócio e padrão clínico
- [`docs/MODULES_AND_FEATURES.md`](./docs/MODULES_AND_FEATURES.md) — Módulos e funcionalidades do sistema
- [`docs/DATA_MODELS_AND_SCHEMAS.md`](./docs/DATA_MODELS_AND_SCHEMAS.md) — Modelos de dados e esquemas JSON
- [`docs/DEPLOYMENT_AND_OPERATIONS.md`](./docs/DEPLOYMENT_AND_OPERATIONS.md) — Deploy, infraestrutura e operação
- [`docs/DESIGN_SYSTEM_VETARO.md`](./docs/DESIGN_SYSTEM_VETARO.md) — Especificação visual e tokens do frontend
- [`docs/FLUXO_PROMPT_LAUDO_ULTRASSOM.md`](./docs/FLUXO_PROMPT_LAUDO_ULTRASSOM.md) — Fluxo de prompt e geração de laudos de ultrassom
- [`docs/PLANEJAMENTO_CLONAGEM_ESTILO_LAUDOS.md`](./docs/PLANEJAMENTO_CLONAGEM_ESTILO_LAUDOS.md) — Especificação da clonagem de estilo visual e textual
- [`docs/AI_AGENT_GUIDELINES.md`](./docs/AI_AGENT_GUIDELINES.md) — Diretrizes de engenharia e invariantes clínicos
