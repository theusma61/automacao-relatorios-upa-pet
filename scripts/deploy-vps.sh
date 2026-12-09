#!/bin/bash
set -e

# ==============================================================================
# Script de Deploy Automático Vetaro SaaS (Executado na VPS pelo CI/CD)
# ==============================================================================

echo "========================================================"
echo "🚀 [CI/CD] INICIANDO DEPLOY AUTOMÁTICO VETARO SAAS"
echo "📅 Data: $(date)"
echo "📍 Diretório: /var/www/vetaro"
echo "========================================================"

cd /var/www/vetaro

# 1. Guarda commit anterior para detecção de mudanças (ou usa PREV_COMMIT vindo do CI)
PREV_COMMIT="${PREV_COMMIT:-$(git rev-parse HEAD 2>/dev/null || echo "")}"

# 2. Só executa git reset se não tiver sido feito previamente pelo GitHub Actions
#    (evita sobrescrever o frontend/dist recém-compilado enviado via SCP)
if [ "${SKIP_GIT_RESET:-false}" != "true" ]; then
  echo "📥 1. Atualizando repositório Git (branch main)..."
  git fetch origin main || echo "⚠️ Aviso: git fetch falhou ou sem credenciais, usando arquivos locais."
  git reset --hard origin/main 2>/dev/null || true
else
  echo "📥 1. Repositório já sincronizado pelo CI/CD (preservando novo frontend/dist)."
fi

NEW_COMMIT=$(git rev-parse HEAD 2>/dev/null || echo "$PREV_COMMIT")
echo "📌 Commit atualizado: $PREV_COMMIT -> $NEW_COMMIT"

# 3. Garante que os diretórios necessários existem
mkdir -p frontend/dist uploads output

# 3.1 Garante que o Nginx do host aceite uploads de arquivos maiores (até 50MB) sem duplicar a diretiva
if command -v nginx >/dev/null 2>&1; then
  UPLOAD_CONF="/etc/nginx/conf.d/vetaro_upload_size.conf"
  EXISTING_CONF=$(grep -El '^[[:space:]]*client_max_body_size[[:space:]]+' /etc/nginx/nginx.conf /etc/nginx/conf.d/*.conf 2>/dev/null | grep -v "^${UPLOAD_CONF}$" || true)
  if [ -n "$EXISTING_CONF" ]; then
    echo "🌐 1.1 Diretiva client_max_body_size já definida no Nginx ($EXISTING_CONF). Removendo $UPLOAD_CONF para evitar duplicidade..."
    rm -f "$UPLOAD_CONF" 2>/dev/null || true
  else
    echo "🌐 1.1 Configurando client_max_body_size 50M no Nginx do host..."
    mkdir -p /etc/nginx/conf.d
    echo "client_max_body_size 50M;" > "$UPLOAD_CONF" 2>/dev/null || true
    if ! nginx -t >/dev/null 2>&1; then
      echo "⚠️ 1.1 nginx -t falhou com $UPLOAD_CONF; revertendo arquivo para não quebrar o Nginx..."
      rm -f "$UPLOAD_CONF" 2>/dev/null || true
    fi
  fi
  nginx -t 2>/dev/null && (nginx -s reload 2>/dev/null || systemctl reload nginx 2>/dev/null || true)
fi

# 4. Verifica se houve alteração em Dockerfile ou docker-compose.yml
NEED_IMAGE_REBUILD=false
if [ -n "$PREV_COMMIT" ] && [ "$PREV_COMMIT" != "$NEW_COMMIT" ]; then
  if git diff --name-only "$PREV_COMMIT" "$NEW_COMMIT" | grep -E "^(Dockerfile|docker-compose\.yml)$" > /dev/null 2>&1; then
    NEED_IMAGE_REBUILD=true
  fi
fi

if [ "$NEED_IMAGE_REBUILD" = true ]; then
  echo "🐳 2. Alteração detectada em Dockerfile/docker-compose. Reconstruindo imagem Docker..."
  docker compose build app
  docker compose up -d
else
  echo "⚡ 2. Nenhuma alteração em Dockerfile. Mantendo imagem base e atualizando volumes..."
  docker compose up -d
fi

# 5. Verifica novas dependências de pacotes (package.json)
if [ -n "$PREV_COMMIT" ] && [ "$PREV_COMMIT" != "$NEW_COMMIT" ]; then
  if git diff --name-only "$PREV_COMMIT" "$NEW_COMMIT" | grep -E "^package(-lock)?\.json$" > /dev/null 2>&1; then
    echo "📦 3. Novas dependências detectadas no package.json. Instalando no container..."
    docker compose exec -T app npm install --omit=dev --no-audit --no-fund < /dev/null || true
  fi
fi

# 6. Valida frontend/dist no bind mount (./:/app) sem nunca apagar o build enviado via SCP
echo "📦 4. Validando frontend/dist e backend (src/server.js) no container upa_app (bind mount ./:/app)..."
if docker compose exec -T app test -f /app/src/server.js < /dev/null; then
  echo "✅ /app/src/server.js presente no container."
else
  echo "❌ [ERRO] /app/src/server.js ausente no container! Abortando deploy."
  exit 1
fi

if docker compose exec -T app test -f /app/frontend/dist/index.html < /dev/null; then
  echo "✅ frontend/dist/index.html já presente e atualizado (preservado)."
else
  echo "⚠️ frontend/dist/index.html ausente. Compilando frontend dentro do container..."
  docker compose exec -T app sh -c "cd /app/frontend && npm install --include=dev --no-audit --no-fund && npm run build && rm -rf node_modules" < /dev/null
fi

# 7. Gera Prisma Client e sincroniza schema do banco de dados (PostgreSQL)
echo "🛡️ 5. Atualizando Prisma Client e schema do PostgreSQL..."
docker compose exec -T app npx prisma generate < /dev/null
docker compose exec -T app npx prisma migrate deploy < /dev/null || true
docker compose exec -T app node scripts/ensure-schema.js < /dev/null || true

# 8. Reinicia a aplicação Node.js e garante que o container upa_app realmente reiniciou
echo "🔄 6. Reiniciando container upa_app..."
STARTED_BEFORE=$(docker inspect upa_app --format '{{.State.StartedAt}}' 2>/dev/null || echo "")
docker compose restart app || docker restart upa_app

STARTED_AFTER=$(docker inspect upa_app --format '{{.State.StartedAt}}' 2>/dev/null || echo "")
if [ -n "$STARTED_BEFORE" ] && [ "$STARTED_BEFORE" = "$STARTED_AFTER" ]; then
  echo "⚠️ docker compose restart não alterou StartedAt ($STARTED_BEFORE). Forçando docker restart upa_app..."
  docker restart upa_app
  STARTED_AFTER=$(docker inspect upa_app --format '{{.State.StartedAt}}' 2>/dev/null || echo "")
fi
echo "🕒 StartedAt: ${STARTED_BEFORE:-desconhecido} -> ${STARTED_AFTER:-desconhecido}"

# 9. Verificação de Saúde real (/health + uptime < 120s para evitar falso positivo)
echo "🩺 7. Verificando integridade e reinício real da aplicação na porta 3000..."
sleep 4

SUCCESS=false
for i in $(seq 1 12); do
  HEALTH_BODY=$(curl -s -w "\n%{http_code}" http://localhost:3000/health 2>/dev/null || printf "\n000")
  STATUS_CODE=$(echo "$HEALTH_BODY" | tail -n 1)
  JSON_BODY=$(echo "$HEALTH_BODY" | sed '$d')

  if [ "$STATUS_CODE" -eq 200 ]; then
    UPTIME_INT=$(echo "$JSON_BODY" | sed -n 's/.*"uptime":\([0-9]*\).*/\1/p')
    if [ -n "$UPTIME_INT" ] && [ "$UPTIME_INT" -lt 120 ]; then
      echo "✅ [HEALTHCHECK] Vetaro reiniciado e respondendo normalmente (HTTP 200 | uptime=${UPTIME_INT}s)!"
      SUCCESS=true
      break
    else
      echo "⚠️ [HEALTHCHECK] HTTP 200 mas uptime=${UPTIME_INT:-desconhecido}s (>= 120s). Aguardando processo novo... tentativa $i/12"
    fi
  else
    echo "⏳ Aguardando subida do servidor (Prisma + Node)... tentativa $i/12 (HTTP $STATUS_CODE)"
  fi
  sleep 2
done

if [ "$SUCCESS" = false ]; then
  echo "❌ [ERRO] Servidor não confirmou reinício saudável em /health. Últimos logs do container upa_app:"
  docker logs --tail 30 upa_app
  exit 1
fi

echo "========================================================"
echo "🎉 DEPLOY CONCLUÍDO COM SUCESSO!"
echo "========================================================"