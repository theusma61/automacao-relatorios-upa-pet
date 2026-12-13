# Modelos de Dados e Esquemas

Este documento descreve os **models relacionais PostgreSQL** definidos em [`prisma/schema.prisma`](../prisma/schema.prisma) e os **contratos JSON** trocados entre frontend, motores de IA e compiladores de documentos.

---

## 1. Modelos Relacionais PostgreSQL (`prisma/schema.prisma`)

O sistema opera sobre **PostgreSQL 16** gerenciado pelo **Prisma ORM** com 15 models:

| Model (`@@map`) | Finalidade Principal |
| :--- | :--- |
| **`Clinica`** (`clinicas`) | Organização/clínica matriz vinculada a usuários e layouts |
| **`Usuario`** (`usuarios`) | Conta do profissional (`email`, `nome`, `role`, `crmv`, `nomeClinica`, `logoUrl`, `assinaturaUrl`, `chavePix`, `temaPreferencia`, `ativo`) |
| **`ConfiguracaoLayout`** (`configuracoes_layout`) | Configurações de tipografia, margens, cores, `modoTemplate` (`padrao_upa` \| `clonado_pdf`), `headerBannerUrl`, `footerLogoUrl`, `assinaturaExtraidaUrl`, `visualConfigJson` e `writingStyleJson` |
| **`ModeloCirurgico`** (`modelos_cirurgicos`) | Modelos cirúrgicos globais (`isGlobal: true`) e privados por `usuarioId` (`id`, `nome`, `sinonimos[]`, `procedimento`, `diagnosticoPreCirurgico`, `descricaoProcedimento`, `evolucaoConsideracoes`) |
| **`ExameLaudo`** (`exames_laudos`) | Histórico e estado de cada laudo de ultrassom (`laudoEstruturado` JSON, `pdfArquivo`, `docxArquivo`, entrega pública `publicToken`/`resumoTutor`/`visualizacoes` e campos financeiros do modo volante) |
| **`RelatorioCirurgico`** (`relatorios_cirurgicos`) | Histórico de relatórios cirúrgicos (`dadosCirurgia` JSON, `tutorNome`, `possuiFoto`, entrega pública e campos financeiros do modo volante) |
| **`Assinatura`** (`assinaturas`) | Assinatura do usuário (`plano`: `GRATUITO`, `TRIAL`, `SOLO`, `PRO`, `CLINICA`; `status`, `cotaLimite`, `ciclo`, `stripeCustomerId`, `stripeSubscriptionId`, `stripePriceId`) |
| **`Fatura`** (`faturas`) | Histórico de faturas (`valor`, `status`, `stripeInvoiceId`, `hostedInvoiceUrl`, `pdfUrl`) |
| **`StripeWebhookEvent`** (`stripe_webhook_events`) | Registro de eventos Stripe já processados para garantir idempotência |
| **`TelemetriaEdicaoLaudo`** (`telemetria_edicoes_laudo`) | Registra diff por `(jobId, orgao)` entre texto/`diagDif` da IA e edição final do veterinário |
| **`PerfilLaudo`** (`perfis_laudo`) | Perfil clonado de laudos de ultrassom (`ordemOrgaos[]`, `vocabularioPreferido`, `frasesNormalidade`, `estiloConclusao`, `layoutDetectado`, `templateVisual`) |
| **`PerfilCirurgico`** (`perfis_cirurgia`) | Perfil clonado de relatórios cirúrgicos (`ordemSecoes[]`, `estiloRedacao`, `vocabularioPreferido`, `layoutDetectado`, `templateVisual`) |
| **`ClinicaParceira`** (`clinicas_parceiras`) | Clínicas atendidas no modo volante (`valorPadraoUltrassom`, `valorPadraoCirurgia`, `percentualRepasse`, `diaFechamento`, `usarIdentidadePropria`) |
| **`TemplateFraseOrgao`** (`templates_frases_orgao`) | Dicionário de frases por órgão (`categoria`: `NORMAL` \| `ALTERACAO` \| `OBSERVACAO`; `modoInsercao`, `origem`, `vezesUsado`, `padraoIa`) |
| **`PreferenciaAprendidaLaudo`** (`preferencias_aprendidas_laudo`) | Preferências extraídas pelo aprendizado contínuo (`categoria`, `subtipo`, `orgao`, `padraoAntes`, `padraoDepois`, `instrucaoPrompt`, `ocorrencias`, `limiarAtivacao`, `jobsEvidencia[]`, `status`: `EM_OBSERVACAO` \| `ATIVA` \| `PAUSADA` \| `IGNORADA`) |

---

## 2. Contratos JSON de Aplicação e IA

### 2.1. Dados do Paciente (`dadosPaciente` / `paciente`)
```json
{
  "nome": "Thor",
  "especie": "Canina",
  "idade": "4 anos",
  "tutor": "Ana Silva",
  "sexo": "Macho",
  "data": "10/11/2026",
  "peso": "14.5 kg",
  "historicoCastracao": ""
}
```

### 2.2. Laudo Estruturado de Ultrassom (`laudoEstruturado` / `laudo`)
```json
[
  {
    "orgao": "BEXIGA",
    "texto": "Em topografia habitual, com formato preservado e repleção líquida adequada. Paredes normoespessas, medindo 0,10 cm, com margens internas regulares. Conteúdo anecogênico e homogêneo límpido."
  },
  {
    "orgao": "BAÇO",
    "texto": "Localizado em topografia habitual, com contornos regulares e bem definidos, com dimensões aumentadas (estendendo-se caudalmente e ultrapassando o polo cranial do rim esquerdo), parênquima com ecogenicidade usual e ecotextura homogênea. Arquitetura vascular preservada.",
    "diagDif": "PROCESSO INFLAMATÓRIO / INFECCIOSO / HEMOPARASITOSES."
  }
]
```
- `diagDif` é opcional; quando informado, não deve incluir o prefixo `DIAG DIF.:` duplicado, pois o compilador aplica a formatação padronizada.

### 2.3. Classificação e Auditoria Visual das Imagens (`classificacaoImagens`)
Gerada na Etapa 1 (`analisador_ia.js`) e enriquecida pelo Validador Biométrico (`referencias_biometricas.js`):
```json
[
  {
    "indice": 0,
    "nomeArquivo": "IMG_001.jpg",
    "sigla": "BEX",
    "orgao": "BEXIGA",
    "prioridade": 1,
    "statusVisual": "NORMAL",
    "medidasLidas": ["0,10 cm"],
    "achadosVisuais": "Parede fina regular e conteúdo anecogênico.",
    "suspeitasDiagnosticas": []
  }
]
```

### 2.4. Modelo Cirúrgico Base (`modelos_cirurgicos/<id>.json`)
```json
{
  "id": "celiotomia_exploratoria",
  "nome": "Celiotomia exploratória de urgência",
  "sinonimos": ["celiotomia", "laparotomia", "corpo estranho gástrico"],
  "procedimento": "Celiotomia exploratória de urgência",
  "diagnosticoPreCirurgico": "Suspeita de corpo estranho gástrico",
  "descricaoProcedimento": "Descrição completa da técnica, antissepsia, incisão, planos e síntese...",
  "evolucaoConsideracoes": "Considerações pós-operatórias..."
}
```
Modelos privados criados no banco têm seu ID prefixado por `${usuarioId}__${slug}` para evitar colisão com os 14 modelos globais.

### 2.5. Papéis RBAC (`ROLES` em `src/services/gerenciador_usuarios.js`)

| Role | Nome Legível | Permissões Ativas |
| :--- | :--- | :--- |
| `admin` | Administrador(a) | `gerar_ultrassom`, `gerar_cirurgia`, `gerenciar_usuarios`, `visualizar_relatorios` |
| `veterinario` *(padrão)* | Médico(a) Veterinário(a) | `gerar_ultrassom`, `gerar_cirurgia`, `visualizar_relatorios` |
| `assistente` | Assistente / Recepção | `visualizar_relatorios` |
| `pendente` | Conta Suspensa (Somente Consulta) | `visualizar_relatorios` |

---

## 3. Configuração do Worker Local Opcional (`config.json`)
Utilizado exclusivamente se o daemon opcional `src/workers/monitor_exames.js` (`npm run start:monitor`) for executado localmente sem variáveis de ambiente:
```json
{
  "pastaMonitorada": "G:\\Meu Drive\\Exames_Monitorados",
  "geminiApiKey": "AIzaSy..."
}
```

---

*Para instruções de implantação, variáveis de ambiente e operação em produção, consulte [DEPLOYMENT_AND_OPERATIONS.md](./DEPLOYMENT_AND_OPERATIONS.md).*
