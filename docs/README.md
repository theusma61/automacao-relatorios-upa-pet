# Documentação Técnica — Vetaro SaaS

Bem-vindo à documentação técnica da plataforma **Vetaro** (`vet-ultrasound-automation`, v2.1.2) — Sistema Multi-Tenant de **Laudos de Ultrassonografia Abdominal** e **Relatórios Cirúrgicos Veterinários**, originado no padrão clínico da **UPA PET (Dra. Camila Bastos — CRMV/MG 22904)**.

---

## Mapa da Documentação

| Documento | Conteúdo Principal |
| :--- | :--- |
| [**Design System Vetaro (`../GEMINI.md`)**](../GEMINI.md) | Direção visual *Clínico / Editorial Limpo*, tokens CSS/Tailwind (Papel Clínico e Sala de Exame), tipografia e restrições de UI. |
| [**1. Arquitetura e Engenharia (`ARCHITECTURE.md`)**](./ARCHITECTURE.md) | Visão sistêmica multi-tenant, diagramas de arquitetura, pipeline de IA e compilação de documentos. |
| [**2. Regras de Negócio Clínicas (`BUSINESS_RULES.md`)**](./BUSINESS_RULES.md) | Padrão canônico da Dra. Camila Bastos, ordem anatômica 1–20, tabela de corte métrico, `DIAG DIF.:`, diretrizes cirúrgicas e validações determinísticas. |
| [**3. Fluxo de Prompt de Ultrassom (`FLUXO_PROMPT_LAUDO_ULTRASSOM.md`)**](./FLUXO_PROMPT_LAUDO_ULTRASSOM.md) | Pipeline em 2 etapas (Auditoria Visual Pura + Redação Somente Texto), biometria, coerência, dicionário `Padrão IA` e aprendizado contínuo. |
| [**4. Módulos e Funcionalidades (`MODULES_AND_FEATURES.md`)**](./MODULES_AND_FEATURES.md) | Inventário detalhado de `src/`, rotas da API, worker opcional e estrutura do frontend React. |
| [**5. Modelos de Dados e Esquemas (`DATA_MODELS_AND_SCHEMAS.md`)**](./DATA_MODELS_AND_SCHEMAS.md) | Models PostgreSQL/Prisma (`prisma/schema.prisma`), contratos JSON de IA/documentos, modelos cirúrgicos e RBAC. |
| [**6. Deploy e Operação (`DEPLOYMENT_AND_OPERATIONS.md`)**](./DEPLOYMENT_AND_OPERATIONS.md) | Docker Compose, Nginx, CI/CD via GitHub Actions para VPS, variáveis de ambiente, Google SSO, Stripe, backup e troubleshooting. |
| [**7. Guia para Agentes de IA e Engenheiros (`AI_AGENT_GUIDELINES.md`)**](./AI_AGENT_GUIDELINES.md) | Invariantes clínicos e arquiteturais, playbooks de extensão, armadilhas comuns e checklist pré-commit. |
| [**8. Planos e Assinaturas (`pricing/planos_assinatura.md`)**](./pricing/planos_assinatura.md) | Tabela oficial de planos (`GRATUITO`, `SOLO`, `PRO`, `CLINICA`), cotas mensais e regras da integração Stripe. |

---

## Resumo da Plataforma

1. **Laudos de Ultrassonografia Abdominal com IA e Auditoria:**
   - Triagem e pré-seleção interativa de capturas de tela (`POST /api/ultrassom/triagem`).
   - Pipeline em 2 etapas no Google Gemini (com suporte a áudio clínico auxiliar), validador biométrico determinístico (0 tokens), auditoria de coerência interna (0 tokens), preview HTML A4 ao vivo e compilação em **PDF** e **DOCX** editável.
2. **Relatórios Cirúrgicos Padronizados:**
   - Entrada via `.docx`, `.pages`, `.txt`, ditado em áudio e fotos intraoperatórias opcionais.
   - Biblioteca com 14 modelos cirúrgicos globais (`modelos_cirurgicos/`), clonagem/personalização por usuário e extração de novos modelos a partir de relatórios existentes.
3. **Personalização, Aprendizado Contínuo, Entrega e Modo Volante:**
   - Clonagem visual e textual a partir de 1 a 10 PDFs (`PerfilLaudo` e `PerfilCirurgico`), Dicionário de Frases por órgão com flag **`Padrão IA`** e aprendizado contínuo pelo diff de edições.
   - Entrega Inteligente (`/l/:token`, QR Code, resumo ao tutor e WhatsApp) e Modo Volante/Financeiro com gestão de Clínicas Parceiras, repasses, extrato em PDF e CSV.

---

## Stack Tecnológica

- **Backend:** Node.js 20, Express 5, Prisma ORM (`@prisma/client` 5), PostgreSQL 16, Zod, Helmet, Express Rate Limit, Pino, Multer, Redis.
- **Frontend:** React 18, Vite 6, Tailwind CSS 3, Lucide React (`frontend/`).
- **Inteligência Artificial:** `@google/generative-ai` (Google Gemini) + módulos determinísticos de 0 tokens (`referencias_biometricas.js`, `auditor_coerencia.js`).
- **Documentos:** Puppeteer / Chromium (PDF), `docx` (DOCX), `jszip`, `qrcode`, `poppler-utils`.
- **Auth & Cobrança:** Google SSO (`google-auth-library`), JWT em cookie HTTP-only (`jsonwebtoken`), Stripe (`stripe`).
- **DevOps & Testes:** Docker, Docker Compose, Nginx, GitHub Actions, Jest 29, Supertest, ESLint 9.
