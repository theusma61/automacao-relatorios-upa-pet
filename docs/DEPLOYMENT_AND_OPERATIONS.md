# Guia de Implantação e Operação (DevOps)

Este documento descreve a configuração de ambiente, infraestrutura em container Docker, pipeline de CI/CD para VPS e operação diária da plataforma **Vetaro** (`vet-ultrasound-automation`).

---

## 1. Infraestrutura em Produção (VPS + Docker Compose + Nginx)

A aplicação roda em VPS Linux atrás de **Nginx** (TLS/HTTPS e `client_max_body_size 50M`), orquestrada pelo [`docker-compose.yml`](../docker-compose.yml):

- **Serviço `postgres` (`postgres:16-alpine`):**
  - Banco `upa_pet_db`, usuário `upa_user`, exposto apenas em `127.0.0.1:5432`.
  - Volume persistente `postgres_data:/var/lib/postgresql/data`.
- **Serviço `app` (build via [`Dockerfile`](../Dockerfile)):**
  - Base `node:20-bookworm-slim` com **Chromium**, **`poppler-utils`**, fontes Liberation/Carlito e OpenSSL.
  - Exposto em `127.0.0.1:3000:3000` (proxiado pelo Nginx).
  - Volumes persistentes: `app_uploads:/app/uploads` e `app_outputs:/app/output`.
  - Comando de boot:
    ```sh
    npx prisma migrate deploy && node scripts/ensure-schema.js && node servidor_web.js
    ```

Subida manual via Docker Compose:
```bash
docker compose up -d --build
```

---

## 2. Pipeline de CI/CD (GitHub Actions -> VPS)

O workflow [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) é acionado em push na branch `main` ou manualmente via `workflow_dispatch`:

1. Instala dependências Node.js do backend e o Chromium do Puppeteer.
2. Compila o frontend React/Vite (`cd frontend && npm ci && npm run build`).
3. Executa a suíte de testes (`npm run test:ci`).
4. Envia `src/`, `servidor_web.js`, `prisma/`, `scripts/` e `frontend/dist/` para `/var/www/vetaro` na VPS via SSH/SCP.
5. Executa [`scripts/deploy-vps.sh`](../scripts/deploy-vps.sh), que configura `client_max_body_size 50M` no Nginx, decide se é necessário rebuildar a imagem Docker (caso `Dockerfile` ou `docker-compose.yml` tenham mudado) e reinicia os containers com checagem de `/health`.

### Secrets necessários no GitHub Actions
- `VPS_HOST`
- `VPS_SSH_KEY`
- `VPS_USER` (opcional, padrão `root`)
- `VPS_PORT` (opcional, padrão `22`)

---

## 3. Variáveis de Ambiente

Baseie-se em [`.env.example`](../.env.example):

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `PORT` | Não | Porta HTTP do servidor Express (padrão `3000`) |
| `APP_BASE_URL` | **Sim** | URL pública da aplicação (ex.: `https://vetaro.com.br` ou `http://localhost:3000`) |
| `DATABASE_URL` | **Sim** | String de conexão PostgreSQL do Prisma |
| `JWT_SECRET` | **Sim** | Segredo de assinatura dos tokens JWT |
| `GEMINI_API_KEY` | **Sim** | Chave principal da API Google Gemini |
| `GEMINI_API_KEY_PAID` | Não | Chave paga opcional para roteamento prioritário |
| `GEMINI_USE_HYDROGEN_PAID` | Não | Ativa/desativa uso da rota paga (`true` / `false`) |
| `GOOGLE_CLIENT_ID` | **Sim** | Client ID OAuth 2.0 do Google Identity Services |
| `ADMIN_EMAILS` / `VET_EMAILS` | Não | E-mails separados por vírgula pré-atribuídos aos papéis `admin` / `veterinario` |
| `UPLOAD_PERSISTENT_DIR` / `OUTPUT_PERSISTENT_DIR` | Não | Diretórios persistentes de uploads e artefatos gerados |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Para cobrança | Chave secreta da Stripe e signing secret do webhook |
| `STRIPE_PRICE_SOLO_MENSAL`, `STRIPE_PRICE_SOLO_ANUAL`, `STRIPE_PRICE_PRO_MENSAL`, `STRIPE_PRICE_PRO_ANUAL`, `STRIPE_PRICE_CLINICA_MENSAL`, `STRIPE_PRICE_CLINICA_ANUAL` | Para cobrança | IDs `price_...` dos planos no Stripe |
| `ALLOW_LOCAL_AI_MOCK` | Não | Apenas desenvolvimento local (`true` somente quando `APP_BASE_URL` e `Host` são `localhost`/`127.0.0.1`/`::1`) |
| `US_PIPELINE_MODO` | Não | `duas_etapas` (padrão) ou `legado` para rollback de emergência do prompt de ultrassom |
| `PDF_CONCURRENCY` | Não | Concorrência da fila de Chromium no `compilador_pdf.js` (padrão `1`) |

---

## 4. Configuração do Google SSO e Stripe

### Google SSO (Google Cloud Console)
No **ID do cliente OAuth 2.0 (Aplicativo Web)**:
- **Origens JavaScript autorizadas:** `https://vetaro.com.br`, `http://localhost:3000`, `http://localhost:5173`.
- **URIs de redirecionamento autorizados:** as mesmas URLs acima.

### Stripe
1. Para criar automaticamente os produtos e preços dos planos (`SOLO`, `PRO`, `CLINICA` mensal/anual), execute:
   ```bash
   npm run stripe:setup
   ```
2. Configure o webhook no Stripe Dashboard apontando para `https://vetaro.com.br/api/stripe/webhook` e copie o `whsec_...` para `STRIPE_WEBHOOK_SECRET`.

---

## 5. Monitoramento, Backup e Troubleshooting

- **Healthcheck (`GET /health`):**
  Retorna:
  ```json
  {
    "status": "ok",
    "service": "Vetaro SaaS Automacao Multi-Tenant",
    "database": "postgresql",
    "frontend": "react-vite",
    "uptime": 123.45
  }
  ```
- **Backup do Banco:** utilize [`scripts/backup_upa_pet.sh`](../scripts/backup_upa_pet.sh) para rotina de dump do PostgreSQL.
- **Problemas comuns:**
  - *Erro de schema/migration em produção:* execute `npx prisma migrate deploy` e `node scripts/ensure-schema.js` (ambos já rodam no entrypoint do `Dockerfile`).
  - *Erro ao gerar PDF no Linux:* verifique `CHROME_BIN=/usr/bin/chromium` / `PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium` no container ou rode `npx puppeteer browsers install chrome` em ambiente sem Docker.
  - *Upload grande barrado com `413 Request Entity Too Large`:* confirme `client_max_body_size 50M;` no Nginx (gerenciado pelo `deploy-vps.sh`).

---

## 6. Worker Local Opcional (`monitor_exames.js`)

Caso utilize o monitoramento de pastas locais sincronizadas (ex.: Google Drive para Desktop):
```bash
npm run start:monitor
```
Configure `WATCH_DIR` e `GEMINI_API_KEY` via ambiente (ou `config.json`). Aguarde 25 segundos de estabilização ou crie `pronto.txt`/`ok.txt` na pasta do exame para disparo imediato.

---

*Para convenções de desenvolvimento e invariantes técnicos, consulte [AI_AGENT_GUIDELINES.md](./AI_AGENT_GUIDELINES.md).*
