# Arquitetura e Engenharia do Sistema

Este documento descreve a arquitetura da plataforma **Vetaro** (`vet-ultrasound-automation`, v2.1.2), detalhando suas camadas, fluxo de dados, pipelines de IA e compilação de documentos.

---

## 1. Visão Geral da Arquitetura

A Vetaro adota uma arquitetura modular orientada a serviços sobre **PostgreSQL 16 + Prisma ORM**, expondo uma API REST multi-tenant (`src/server.js`) que serve o frontend SPA em **React + Vite** (`frontend/dist/`). Para ambientes locais sincronizados com Google Drive, o repositório mantém ainda o worker opcional `src/workers/monitor_exames.js`.

```mermaid
flowchart TD
    subgraph ENTRADA["Canais de Entrada"]
        A1["Portal Web Vetaro<br>(React 18 + Vite + Tailwind + Google SSO)"]
        A2["Worker Local Opcional<br>(src/workers/monitor_exames.js)"]
    end

    subgraph API_CORE["Servidor Web & Multi-Tenancy (servidor_web.js -> src/server.js)"]
        B1["Express 5 REST API<br>(Auth JWT + RBAC + Zod + Helmet + Rate Limit)"]
        B2[("PostgreSQL 16<br>via Prisma ORM")]
        B3[("Storage Persistente<br>uploads/ e output/")]
    end

    subgraph AI_PIPELINE["Pipeline de IA e Validação"]
        C1["Triagem & Análise Ultrassom<br>(src/ai/analisador_ia.js + audio_utils.js)"]
        C2["Validador Biométrico 0 tokens<br>(src/ai/referencias_biometricas.js)"]
        C3["Aprendizado Contínuo + Dicionário Padrão IA<br>(aprendizado_continuo.js + servico_templates_frases.js)"]
        C4["Auditor de Coerência 0 tokens<br>(src/ai/auditor_coerencia.js)"]
        C5["Analisador Cirúrgico + Clonagem PDF<br>(analisador_cirurgia.js + extrator_padrao_laudo.js)"]
    end

    subgraph COMPILADORES["Compiladores de Documentos"]
        D1["motor_laudo.js + renderizador_layout_laudo.js<br>(HTML A4 / Preview ao Vivo)"]
        D2["motor_cirurgia.js<br>(Relatório 1 Pág + Anexo Foto)"]
        D3["gerar_docx.js<br>(OOXML via biblioteca docx)"]
        D4["compilador_pdf.js<br>(Puppeteer / Chromium com p-queue concurrency=1)"]
    end

    subgraph SAIDA["Artefatos e Entrega"]
        E1["PDF & DOCX Oficiais"]
        E2["Entrega Inteligente (/l/:token + QR Code + Resumo Tutor)"]
        E3["Financeiro / Extratos PDF & CSV"]
    end

    A1 -->|HTTP / Multipart| B1
    A2 -->|FS Watcher Debounce 25s| C1
    A2 -->|FS Watcher Debounce 25s| C5

    B1 <--> B2
    B1 <--> B3

    B1 -->|Ultrassom| C1
    C1 --> C2
    C3 -.->|Frases e Preferências| C1
    C2 --> C4
    B1 -->|Cirurgia / Clonagem| C5

    C4 -->|JSON Estruturado| D1
    C5 -->|JSON Estruturado| D2

    D1 --> D3
    D1 --> D4
    D2 --> D3
    D2 --> D4

    D3 --> E1
    D4 --> E1
    B1 --> E2
    B1 --> E3
```

---

## 2. Camadas do Sistema

### 2.1. Entrypoint e Núcleo HTTP (`servidor_web.js` e `src/server.js`)
- **`servidor_web.js`:** entrypoint de compatibilidade na raiz para Docker, VPS e `npm start`; carrega e executa `bootServidor()` de `src/server.js`.
- **`src/server.js`:** concentra middlewares de segurança (`helmet`, `cors`, `express-rate-limit`, `cookie-parser`, validação via `zod`, logs estruturados via `pino`), autenticação, controle de cotas e todos os endpoints REST e rotas públicas (incluindo `/l/:token`, `/sitemap.xml`, `/robots.txt`, `/llms.txt` e `/health`).
- **Frontend estático:** em produção, `src/server.js` serve os arquivos compilados de `frontend/dist/`. Em desenvolvimento, o Vite roda na porta `5173` com proxy configurado em `frontend/vite.config.js` para `http://localhost:3000`.

### 2.2. Frontend SPA (`frontend/src/`)
- Construído com **React 18**, **Vite 6**, **Tailwind CSS 3** e **Lucide React**, seguindo o Design System definido em [`GEMINI.md`](../GEMINI.md) (Modo Claro *Papel Clínico* padrão e Modo Escuro *Sala de Exame* opcional).
- Páginas principais: `LandingPage`, `LoginPage`, `DashboardHome`, `UltrasoundGenerator`, `SurgeryGenerator`, `HistoryPage`, `MeusPadroesPage`, `ClinicasFinanceiroPage` e `SettingsPage`.
- Recursos de produtividade: triagem/pré-seleção com tours de onboarding (`PreSelectionOnboardingTour`, `UltrasoundAudioTour`), gravador de áudio clínico (`AudioRecorderInput`), dicionário de frases (`DicionarioTemplatesPanel`), preview A4 em tempo real (`LiveA4HtmlPreview`) e rascunhos offline (`offlineDraftDb.js`).

### 2.3. Pipeline de IA Multimodal e Validação Determinística (`src/ai/`)
- **Ultrassonografia (`analisador_ia.js`):** executa por padrão um fluxo em **2 etapas** (`US_PIPELINE_MODO=duas_etapas`) separando a auditoria visual pura (Etapa 1, com suporte opcional a áudio clínico via `audio_utils.js`) da redação somente texto (Etapa 2). Entre as etapas atuam:
  - **Validador Biométrico (`referencias_biometricas.js`):** 0 tokens; promove órgãos limítrofes/alterados com base em medidas reais de calipers por espécie.
  - **Dicionário `Padrão IA` e Aprendizado Contínuo:** injeta frases padrão de normalidade (`TemplateFraseOrgao.padraoIa`) e preferências ativas aprendidas pelo diff de edições (`PreferenciaAprendidaLaudo`).
  - **Auditor de Coerência (`auditor_coerencia.js`):** 0 tokens; valida sexo × órgãos reprodutivos, histórico de castração, lateralidade renal (`RE` × `RD`) e cobertura das considerações finais.
- **Cirurgia (`analisador_cirurgia.js`):** processa `.docx`, `.pages`, `.txt` ou áudios ditados, mapeando contra os 14 modelos globais e modelos personalizados do usuário no PostgreSQL, além de extrair novos modelos a partir de relatórios existentes.
- **Clonagem de Padrão (`extrator_ativos_pdf.js`, `extrator_padrao_laudo.js`, `identificador_padrao_laudo.js`, `identificador_padrao_cirurgia.js`):** analisa de 1 a 10 PDFs do veterinário para extrair layout visual, cabeçalho/assinatura e estilo textual para `PerfilLaudo` e `PerfilCirurgico`.

### 2.4. Compilação de Documentos (`src/documents/`)
- **Laudos de Ultrassom (`motor_laudo.js` + `renderizador_layout_laudo.js`):** gera HTML A4 (usado tanto para preview ao vivo no browser quanto para compilação PDF) respeitando o modo padrão Vetaro/UPA PET ou o layout/ativos clonados do profissional (`modoTemplate === 'clonado_pdf'`), além do `.docx` via `gerar_docx.js`.
- **Relatórios Cirúrgicos (`motor_cirurgia.js`):** compila PDF e DOCX garantindo a diagramação do relatório em 1 página A4 no texto principal e registro fotográfico opcional na Página 2.
- **Compilador PDF (`compilador_pdf.js`):** utiliza **Puppeteer/Chromium** em fila com `p-queue@6.6.2` (`PDF_CONCURRENCY=1` por padrão) e bloqueio de requisições de rede externas (anti-SSRF) para estabilidade de memória em VPS.

### 2.5. Autenticação, RBAC e Multi-Tenancy
- **Autenticação:** Google Identity Services (`POST /api/auth/google` validado via `google-auth-library`) gera token **JWT** assinado e armazenado em cookie HTTP-only (`upa_pet_token`).
- **Papéis (`ROLES` em `src/services/gerenciador_usuarios.js`):**
  - `admin`: acesso completo, emissão, administração de usuários, planos e configurações de IA.
  - `veterinario` *(papel padrão para novas contas)*: emissão de ultrassom e relatórios cirúrgicos, personalização de padrões, modo volante e histórico próprio.
  - `assistente`: visualização de relatórios (`visualizar_relatorios`).
  - `pendente`: conta restrita ao modo somente consulta (`visualizar_relatorios`).
- **Isolamento de Dados:** registros de `ExameLaudo`, `RelatorioCirurgico`, `ConfiguracaoLayout`, `PerfilLaudo`, `PerfilCirurgico`, `TemplateFraseOrgao`, `PreferenciaAprendidaLaudo`, `ClinicaParceira`, `Assinatura` e modelos privados (`ModeloCirurgico` com `isGlobal: false`) são escopados por `usuarioId`.

### 2.6. Assinaturas Stripe, Entrega Inteligente e Modo Volante
- **Assinaturas e Cotas (`gerenciador_assinatura.js` + `servico_stripe.js`):** planos `GRATUITO`, `SOLO`, `PRO`, `CLINICA` e `ILIMITADO`, com reserva de slot em memória contra concorrência/TOCTOU, Stripe Checkout, Customer Portal e processamento idempotente de webhooks (`StripeWebhookEvent`).
- **Entrega Inteligente (`servico_compartilhamento.js`):** gera tokens públicos (`/l/:token`, `/l/:token/pdf`), QR Code opcional no rodapé, resumo acessível para o tutor via IA e contabilização de visualizações.
- **Modo Volante (`servico_volante.js`):** cadastro de `ClinicaParceira`, cálculo automático de valores e repasses por exame/cirurgia, quitação em lote, extrato em PDF e exportação CSV.

---

## 3. Ciclo de Vida de Arquivos e Armazenamento (`src/config/paths.js`)

- **`UPLOADS_DIR`:** controlado por `UPLOAD_PERSISTENT_DIR` (ex.: `/app/uploads` no Docker) ou `./uploads` localmente. Armazena logos, assinaturas, ativos extraídos de PDFs clonados e imagens preservadas de exames (e arquivos temporários de upload removidos em blocos `finally`).
- **`OUTPUT_DIR`:** controlado por `OUTPUT_PERSISTENT_DIR` (ex.: `/app/output` no Docker) ou fallback em `os.tmpdir()` para armazenamento dos PDFs e DOCXs gerados por `jobId`.
- **Banco de Dados:** PostgreSQL 16 gerenciado por Prisma (`prisma/schema.prisma`).
- **Modelos Cirúrgicos Globais:** arquivos JSON versionados em `modelos_cirurgicos/*.json`, sincronizados com o banco via `syncModelosDoJson()`.

---

*Para detalhes sobre as regras clínicas e critérios diagnósticos, consulte [BUSINESS_RULES.md](./BUSINESS_RULES.md).*
