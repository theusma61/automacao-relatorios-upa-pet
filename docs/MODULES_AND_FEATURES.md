# Módulos e Funcionalidades do Sistema

Este documento inventaria os módulos reais presentes no repositório da plataforma **Vetaro** (`servidor_web.js`, `src/`, `frontend/` e `src/workers/`), suas responsabilidades e principais interfaces.

---

## 1. Entrypoint e Núcleo HTTP (`servidor_web.js` e `src/server.js`)

- **`servidor_web.js`:** entrypoint raiz de compatibilidade para Docker, VPS e `npm start`; invoca `bootServidor()` de `src/server.js`.
- **`src/server.js`:** servidor HTTP Express 5 multi-tenant responsável por segurança (`helmet`, `cors`, `express-rate-limit`, `cookie-parser`, validação `zod`, logs estruturados `pino`), entrega do SPA React (`frontend/dist/`), rotas SSR de SEO e todos os endpoints da API.

### Grupos de Endpoints da API

| Grupo | Principais Rotas | Finalidade |
| :--- | :--- | :--- |
| **Auth & Perfil** | `GET /api/auth/config`, `GET /api/auth/me`, `POST /api/auth/google`, `POST /api/auth/logout`, `POST /api/perfil/profissional`, `GET/POST /api/usuario/tema` | Google SSO, sessão JWT em cookie HTTP-only (`upa_pet_token`), dados profissionais (logo/assinatura/CRMV) e tema |
| **Ultrassom** | `POST /api/ultrassom/triagem`, `POST /api/ultrassom`, `POST /api/ultrassom/preview-html`, `POST /api/ultrassom/recompilar`, `GET /api/ultrassom/:jobId/dados`, `GET /api/exames/:jobId/imagem/:nomeArquivo` | Triagem inicial das capturas, análise multimodal com IA + áudio auxiliar, preview HTML A4 ao vivo e recompilação PDF/DOCX |
| **Cirurgia & Modelos** | `POST /api/cirurgia`, `POST /api/cirurgia/preview-html`, `POST /api/cirurgia/recompilar`, `GET /api/cirurgia/:jobId/dados`, `GET/POST/DELETE /api/modelos-cirurgicos`, `POST /api/modelos-cirurgicos/:id/clonar`, `POST /api/modelos-cirurgicos/extrair-de-relatorio` | Processamento de fichas/áudios cirúrgicos, preview/recompilação e CRUD de modelos globais e privados |
| **Layout & Clonagem** | `GET/PUT /api/layout-config`, `POST /api/layout-config/importar-pdfs`, `POST /api/layout-config/reset`, `POST /api/laudos/aprender-padrao`, `GET/PUT/DELETE /api/laudos/meu-perfil`, `POST /api/laudos/preview-padrao`, `POST /api/laudos/preview-padrao-html`, `POST /api/cirurgia/aprender-padrao`, `GET/PUT/DELETE /api/cirurgia/meu-perfil` | Editor de layout (`snake_case`) e clonagem visual/textual de 1 a 10 PDFs de ultrassom e cirurgia |
| **Dicionário de Frases (`Padrão IA`)** | `GET/POST /api/laudos/templates`, `POST /api/laudos/templates/lote`, `PUT/DELETE /api/laudos/templates/:id`, `PATCH /api/laudos/templates/:id/padrao-ia`, `POST /api/laudos/templates/:id/uso`, `GET /api/laudos/templates/laudos-disponiveis`, `POST /api/laudos/templates/extrair-historico`, `POST /api/laudos/templates/extrair-pdfs` | Biblioteca de frases por órgão (`NORMAL`, `ALTERACAO`, `OBSERVACAO`) com flag unificada `Padrão IA` e extração de histórico/PDFs |
| **Aprendizado Contínuo** | `GET /api/laudos/aprendizado`, `POST /api/laudos/aprendizado/reanalisar`, `PATCH/DELETE /api/laudos/aprendizado/:id` | Gerenciamento das preferências aprendidas pelo diff de edições do veterinário |
| **Histórico & Downloads** | `GET /api/historico`, `GET /api/pacientes/historico`, `GET /downloads/:jobId/:filename`, `GET /downloads/:jobId/fotos/:filename` | Listagem paginada/filtrada de exames e cirurgias e download seguro de PDF, DOCX e imagens |
| **Assinaturas & Stripe** | `GET /api/assinatura/uso`, `GET /api/assinatura/status-cota`, `POST /api/assinatura/trocar-plano`, `GET /api/stripe/config`, `POST /api/stripe/checkout-session`, `POST /api/stripe/portal-session`, `POST /api/stripe/confirm-session`, `POST /api/stripe/webhook` | Controle de cotas mensais, Checkout, Customer Portal e webhooks idempotentes |
| **Entrega Inteligente** | `POST /api/compartilhamento/:tipo/:id/link`, `PATCH /api/compartilhamento/:tipo/:id/status`, `POST/PUT /api/compartilhamento/:tipo/:id/resumo-tutor`, `POST /api/compartilhamento/:tipo/:id/registrar-envio`, `GET/PUT /api/preferencias/qrcode-rodape`, `GET /l/:token`, `GET /l/:token/pdf` | Links públicos compartilháveis, QR Code no rodapé, resumo acessível para o tutor e rastreamento de visualizações |
| **Modo Volante & Financeiro** | `GET/POST/PUT/DELETE /api/clinicas-parceiras`, `GET /api/financeiro/resumo`, `GET /api/financeiro/lancamentos`, `PATCH /api/financeiro/lancamentos/:tipo/:id`, `POST /api/financeiro/clinicas/:clinicaId/quitar-pendentes`, `GET /api/financeiro/clinicas/:clinicaId/extrato.pdf`, `GET /api/financeiro/exportar.csv` | Cadastro de clínicas parceiras, repasses, quitação em lote, extrato em PDF e CSV |
| **Admin, Dev & Saúde** | `GET /api/admin/usuarios`, `POST /api/admin/usuarios/role`, `POST /api/admin/usuarios/plano`, `GET/POST /api/admin/ia-config`, `GET /api/admin/telemetria-edicoes`, `GET/POST /api/dev/ia-mock`, `GET /health` | Gestão RBAC/planos, configuração de roteamento IA, telemetria, toggle de simulação local (apenas `localhost` + `ALLOW_LOCAL_AI_MOCK=true`) e healthcheck |
| **SEO Público** | `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/og-image.png`, páginas SSR de SEO | Indexação orgânica e conteúdo semântico para buscadores |

---

## 2. Inteligência Artificial e Validações (`src/ai/`)

- **`analisador_ia.js`:** motor de ultrassonografia abdominal. Realiza triagem (`triarImagensUltrassom`), auditoria visual pura + redação em 2 etapas (`analisarExameComIA`, com fallback de modelos Gemini e modo mock local protegido por trava dupla `isAmbienteLocalSeguro`), além de sanitização e ordenação canônica de imagens.
- **`referencias_biometricas.js`:** validador biométrico determinístico (0 tokens). Exporta `validarBiometriaExame` e `REFERENCIAS_BIOMETRICAS`, promovendo órgãos de `NORMAL` para `SUSPEITO` quando medidas lineares reais em `cm`/`mm` excedem referências conservadoras por espécie.
- **`auditor_coerencia.js`:** auditoria determinística pós-Etapa 2 (0 tokens) via `auditarCoerenciaLaudo`. Verifica coerência sexo × órgãos reprodutivos, histórico de castração, lateralidade renal (`RE` × `RD`) e cobertura das `CONSIDERAÇÕES`.
- **`audio_utils.js`:** validação de formato/tamanho (`MAX_AUDIO_BYTES`, `obterMimeTypeAudio`, `validarArquivoAudio`) e conversão de áudio clínico auxiliar em `inlineData` (`audioParaGenerativePart`).
- **`analisador_cirurgia.js`:** analisa fichas (`.docx`, `.pages`, `.txt`) e áudios cirúrgicos (`analisarCirurgiaComIA`) e extrai novos modelos cirúrgicos reutilizáveis (`extrairModeloCirurgicoDeRelatorio`).
- **`extrator_ativos_pdf.js` & `extrator_padrao_laudo.js`:** extração de ativos visuais (banners, assinaturas, logos) via rasterização/recorte e extração de geometria, fontes e campos de paciente de 1 a 10 PDFs de referência.
- **`identificador_padrao_laudo.js` & `identificador_padrao_cirurgia.js`:** inferência do estilo textual, ordem de órgãos/seções e vocabulário médico a partir de PDFs enviados pelo usuário.

---

## 3. Configuração e Infraestrutura (`src/config/`)

- **`db.js`:** singleton do `PrismaClient` para PostgreSQL.
- **`paths.js`:** centraliza caminhos canônicos (`ROOT_DIR`, `ASSETS_DIR`, `UPLOADS_DIR`, `OUTPUT_DIR`, `LOGS_DIR`, `MODELOS_CIRURGICOS_DIR`, `FRONTEND_DIST_DIR`).
- **`logger.js`:** logger estruturado Pino (`logger`, `requestLogger`, `createModuleLogger`) e métricas de execução.
- **`validation.js`:** schemas Zod (`authSchemas`, `adminSchemas`, `temaSchemas`, `perfilSchemas`, `modelosSchemas`, `ultrassomSchemas`, `cirurgiaSchemas`, `layoutSchemas`, etc.) e middlewares `validate`, `validateQuery`, `validateParams`.

---

## 4. Documentos (`src/documents/`)

- **`motor_laudo.js`:** gera HTML de laudo padrão e clonado (`gerarHtmlExame`, `gerarHtmlTemplateClonado`) e orquestra a compilação de PDF e DOCX (`gerarDocumentosExame`).
- **`renderizador_layout_laudo.js`:** motor de renderização A4 compartilhado (`construirHtmlLaudo`, `calcularAutoFitLaudoTextual`, `distribuirFotosEquilibradas`, `renderizarRodape`), atendendo tanto ao Preview ao Vivo quanto ao PDF final.
- **`motor_cirurgia.js`:** compila relatórios cirúrgicos em HTML, PDF e DOCX (`gerarHtmlCirurgico`, `gerarPdfCirurgico`, `gerarDocxCirurgico`, `gerarDocumentosCirurgicos`), preservando a página única no texto principal + página opcional de foto intraoperatória.
- **`gerar_docx.js`:** construtor OOXML nativo (`gerarDocxLaudo`) com a biblioteca `docx`.
- **`gerar_html.js`:** gerador HTML de laudo utilizado em fluxos auxiliares (`gerarRelatorioHTML`).
- **`compilador_pdf.js`:** compilador PDF (`compilarPDF`, `filaPdf`, `fecharBrowserCompartilhado`) usando Puppeteer/Chromium com fila de concorrência única (`p-queue@6.6.2`) e bloqueio de requisições de rede externas (anti-SSRF).
- **`leitor_docx.js` & `leitor_pages.js`:** extratores de texto de `.docx` (via `jszip` lendo cabeçalhos e `word/document.xml`) e `.pages` (pacotes iWork via `jszip`).

---

## 5. Serviços de Domínio (`src/services/`)

- **`gerenciador_usuarios.js`:** RBAC (`ROLES`), normalização de URLs de upload, criação/atualização de usuários e perfis profissionais no Prisma.
- **`gerenciador_modelos.js`:** CRUD de `ModeloCirurgico` (globais + privados por `usuarioId`), clonagem, inferência por texto e sincronização inicial de `modelos_cirurgicos/*.json` (`syncModelosDoJson`).
- **`gerenciador_layout.js`:** persistência de `ConfiguracaoLayout` mantendo contrato `snake_case` e conversões para `docx` (`medidaParaTwips`, `ptParaHalfPoints`, `converterParaDocx`).
- **`gerenciador_perfil_laudo.js` & `gerenciador_perfil_cirurgico.js`:** leitura, salvamento e desativação de `PerfilLaudo` e `PerfilCirurgico`.
- **`servico_templates_frases.js`:** gestão do Dicionário de Frases (`TemplateFraseOrgao`), flag unificada `Padrão IA` (`definirPadraoIaTemplate`, `obterMapaNormalidadePadraoIa`), migração/sincronização com `PerfilLaudo` e extração de histórico/PDFs.
- **`aprendizado_continuo.js` & `telemetria_edicoes.js`:** cálculo de diff (`calcularDiffLaudoIA`), registro de `TelemetriaEdicaoLaudo`, consolidação de padrões recorrentes (`PreferenciaAprendidaLaudo`), promoção automática ao atingir o limiar (padrão `3`) e injeção no prompt/frases.
- **`servico_historico.js`:** busca inteligente, filtros por tipo/data e paginação de `ExameLaudo` e `RelatorioCirurgico`.
- **`servico_compartilhamento.js`:** tokens públicos (`/l/:token`), QR Code (`qrcode`), resumo ao tutor via IA e renderização HTML da página pública.
- **`servico_volante.js`:** limites por plano de `ClinicaParceira`, cálculo de repasses, agregação financeira, geração de CSV e extrato de cobrança em PDF.
- **`gerenciador_assinatura.js` & `servico_stripe.js`:** tabela `TABELA_PLANOS`, verificação e reserva anti-TOCTOU de cota mensal, Stripe Checkout, Customer Portal e webhooks idempotentes.
- **`servico_seo.js` & `paginas_seo.js`:** geração de `sitemap.xml`, JSON-LD e páginas SSR de SEO.
- **`seed.js`:** carga inicial de modelos globais, layout padrão e usuários base.

---

## 6. Worker Local Opcional (`src/workers/monitor_exames.js`)

- Monitora pastas locais sincronizadas (ex.: Google Drive para Desktop) via `chokidar`, separando `Ultrassom/` e `Cirurgias/` com debounce de 25 segundos e gatilhos `pronto.txt`, `ok.txt` e `reprocessar.txt`.

---

## 7. Frontend React (`frontend/src/`)

- **Contextos:** `AuthContext.jsx` e `ThemeContext.jsx`.
- **Serviços:** `api.js` (cliente HTTP para toda a API) e `offlineDraftDb.js` (rascunhos locais via IndexedDB).
- **Páginas:** `LandingPage.jsx`, `LoginPage.jsx`, `DashboardHome.jsx`, `UltrasoundGenerator.jsx`, `SurgeryGenerator.jsx`, `HistoryPage.jsx`, `MeusPadroesPage.jsx`, `ClinicasFinanceiroPage.jsx`, `SettingsPage.jsx`.
- **Componentes & Modais principais:** `UltrasoundImageSelector.jsx`, `UltrasoundImageAnalyzer.jsx`, `AudioRecorderInput.jsx`, `VoiceDictationButton.jsx`, `LiveA4HtmlPreview.jsx`, `DicionarioTemplatesPanel.jsx`, `AprendizadoContinuoTab.jsx`, `EstiloLaudoTab.jsx`, `EstiloCirurgiaTab.jsx`, `VolanteSelectorBar.jsx`, `PreSelectionOnboardingTour.jsx`, `UltrasoundAudioTour.jsx`, além dos modais em `components/modals/`.
