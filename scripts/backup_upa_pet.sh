#!/usr/bin/env bash
# ==============================================================================
# VETARO — Backup Diário Automatizado (PostgreSQL + Volumes -> Google Drive)
# ==============================================================================
# - Gera dump direto validado do PostgreSQL (pg_dump -Fc + pg_restore --list)
# - Sincroniza volumes Docker (app_uploads e app_outputs) de forma incremental
#   com histórico de 30 dias (--backup-dir) para economizar espaço no Drive
# - Mantém retenção automática: 7 dias na VPS / 30 dias no Google Drive
# - Envia alertas de falha e resumo diário via Telegram
#
# Uso:
#   bash scripts/backup_upa_pet.sh [--dry-run] [--test-telegram] [--skip-telegram] [--config /caminho/backup.env]
# ==============================================================================

set -Eeuo pipefail
umask 077

# --- Opções de linha de comando ---
CONFIG_FILE="${BACKUP_CONFIG_FILE:-/etc/vetaro/backup.env}"
DRY_RUN="false"
TEST_TELEGRAM="false"
SKIP_TELEGRAM="false"

usage() {
  cat <<'EOF'
Uso: backup_upa_pet.sh [opções]

Opções:
  --config <arquivo>  Caminho do arquivo backup.env (padrão: /etc/vetaro/backup.env)
  --dry-run           Valida Postgres, volumes e rclone sem alterar o Google Drive nem remover arquivos
  --test-telegram     Envia uma mensagem de teste para o Telegram configurado e encerra
  --skip-telegram     Não envia mensagens ao Telegram nesta execução
  -h, --help          Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config)
      CONFIG_FILE="${2:-}"
      shift 2
      ;;
    --dry-run)
      DRY_RUN="true"
      shift
      ;;
    --test-telegram)
      TEST_TELEGRAM="true"
      shift
      ;;
    --skip-telegram)
      SKIP_TELEGRAM="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Opção desconhecida: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

# --- Carrega configurações (/etc/vetaro/backup.env) ---
if [[ -f "$CONFIG_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$CONFIG_FILE"
fi

# --- Valores padrão ---
ENVIRONMENT_LABEL="${ENVIRONMENT_LABEL:-Vetaro Produção}"
PG_CONTAINER="${PG_CONTAINER:-upa_postgres}"
PG_USER="${PG_USER:-upa_user}"
PG_DB="${PG_DB:-upa_pet_db}"

UPLOADS_VOLUME="${UPLOADS_VOLUME:-upa_pet_app_uploads}"
OUTPUTS_VOLUME="${OUTPUTS_VOLUME:-upa_pet_app_outputs}"
BACKUP_UPLOADS="${BACKUP_UPLOADS:-true}"
BACKUP_OUTPUTS="${BACKUP_OUTPUTS:-true}"

RCLONE_REMOTE="${RCLONE_REMOTE:-vetaro_drive}"
RCLONE_BASE_DIR="${RCLONE_BASE_DIR:-Vetaro_Backups}"
RCLONE_CONFIG="${RCLONE_CONFIG:-}"
RCLONE_BWLIMIT="${RCLONE_BWLIMIT:-}"

LOCAL_BACKUP_DIR="${LOCAL_BACKUP_DIR:-/var/backups/vetaro}"
LOCAL_RETENTION_DAYS="${LOCAL_RETENTION_DAYS:-7}"
REMOTE_RETENTION_DAYS="${REMOTE_RETENTION_DAYS:-30}"
LOG_FILE="${LOG_FILE:-/var/log/vetaro-backup.log}"
DISK_WARN_PERCENT="${DISK_WARN_PERCENT:-85}"

TELEGRAM_BOT_TOKEN="${TELEGRAM_BOT_TOKEN:-}"
TELEGRAM_CHAT_ID="${TELEGRAM_CHAT_ID:-}"
TELEGRAM_NOTIFY_ON_SUCCESS="${TELEGRAM_NOTIFY_ON_SUCCESS:-true}"

LOCK_FILE="${LOCK_FILE:-/var/lock/vetaro-backup.lock}"
if [[ ! -w "$(dirname "$LOCK_FILE")" ]]; then
  LOCK_FILE="/tmp/vetaro-backup.lock"
fi
HOSTNAME_LABEL="$(hostname -s 2>/dev/null || echo "vps")"
START_EPOCH="$(date +%s)"
TIMESTAMP="$(TZ='America/Sao_Paulo' date +%Y-%m-%d_%H%M%S)"
DATE_TAG="$(TZ='America/Sao_Paulo' date +%Y-%m-%d)"
HUMAN_DATE="$(TZ='America/Sao_Paulo' date '+%d/%m/%Y %H:%M:%S BRT')"

RUN_LOG="$(mktemp /tmp/vetaro-backup-run.XXXXXX)"
DUMP_TMP=""
CURRENT_STEP="Inicialização"
ERROR_NOTIFIED="0"

# Garante diretório do arquivo de log (se possível)
mkdir -p "$(dirname "$LOG_FILE")" 2>/dev/null || true

log() {
  local level="$1"
  shift
  local msg="[$(TZ='America/Sao_Paulo' date '+%Y-%m-%d %H:%M:%S')] [${level}] $*"
  echo "$msg"
  echo "$msg" >> "$RUN_LOG" 2>/dev/null || true
  if [[ -w "$LOG_FILE" ]] || [[ -w "$(dirname "$LOG_FILE")" ]]; then
    echo "$msg" >> "$LOG_FILE" 2>/dev/null || true
  fi
}

cleanup() {
  if [[ -n "$DUMP_TMP" && -f "$DUMP_TMP" ]]; then
    rm -f "$DUMP_TMP" || true
  fi
  rm -f "$RUN_LOG" || true
}

send_telegram() {
  local text="$1"
  if [[ "$SKIP_TELEGRAM" == "true" ]]; then
    log "INFO" "Envio Telegram ignorado (--skip-telegram)."
    return 0
  fi
  if [[ -z "$TELEGRAM_BOT_TOKEN" || -z "$TELEGRAM_CHAT_ID" ]]; then
    log "WARN" "TELEGRAM_BOT_TOKEN ou TELEGRAM_CHAT_ID não configurados; notificação não enviada."
    return 0
  fi
  if ! command -v curl >/dev/null 2>&1; then
    log "WARN" "curl não encontrado; notificação Telegram não enviada."
    return 0
  fi

  # Limita tamanho abaixo do teto da API do Telegram (4096 chars)
  if (( ${#text} > 3850 )); then
    text="${text:0:3800}
...(truncado)"
  fi

  if ! curl -fsS --max-time 20 -X POST \
    "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
    --data-urlencode "text=${text}" \
    --data-urlencode "disable_web_page_preview=true" \
    >/dev/null; then
    log "WARN" "Falha ao enviar notificação para o Telegram."
    return 1
  fi
  return 0
}

send_failure_alert() {
  local exit_code="$1"
  local detail="$2"

  if [[ "$ERROR_NOTIFIED" == "1" ]]; then
    return 0
  fi
  ERROR_NOTIFIED="1"

  local tail_logs=""
  if [[ -f "$RUN_LOG" ]]; then
    tail_logs="$(tail -n 15 "$RUN_LOG" 2>/dev/null || true)"
  fi

  local mode_prefix=""
  if [[ "$DRY_RUN" == "true" ]]; then
    mode_prefix="[DRY-RUN] "
  fi

  local alert_msg
  alert_msg="❌ ${mode_prefix}FALHA NO BACKUP — ${ENVIRONMENT_LABEL}
Servidor: ${HOSTNAME_LABEL}
Data: ${HUMAN_DATE}
Etapa: ${CURRENT_STEP}
Motivo: ${detail} (exit=${exit_code})

Últimos logs:
${tail_logs}"

  send_telegram "$alert_msg" || true
}

fail() {
  local reason="$1"
  local code="${2:-1}"
  log "ERROR" "${reason}"
  send_failure_alert "$code" "$reason"
  exit "$code"
}

on_error() {
  local exit_code="$1"
  local line_no="$2"
  local failed_cmd="$3"

  if [[ "$ERROR_NOTIFIED" == "1" ]]; then
    exit "$exit_code"
  fi

  log "ERROR" "Falha na etapa '${CURRENT_STEP}' (linha ${line_no}, exit=${exit_code}): ${failed_cmd}"
  send_failure_alert "$exit_code" "erro na linha ${line_no}: ${failed_cmd}"
  exit "$exit_code"
}

trap cleanup EXIT
trap 'on_error $? $LINENO "$BASH_COMMAND"' ERR

# --- Modo teste do Telegram ---
if [[ "$TEST_TELEGRAM" == "true" ]]; then
  CURRENT_STEP="Teste de notificação Telegram"
  if [[ -z "$TELEGRAM_BOT_TOKEN" || -z "$TELEGRAM_CHAT_ID" ]]; then
    log "ERROR" "Defina TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID em ${CONFIG_FILE}."
    exit 1
  fi
  log "INFO" "Enviando mensagem de teste para o Telegram..."
  if send_telegram "✅ Teste de alerta Vetaro Backup OK!
Ambiente: ${ENVIRONMENT_LABEL}
Servidor: ${HOSTNAME_LABEL}
Data: ${HUMAN_DATE}"; then
    log "INFO" "Mensagem de teste entregue com sucesso no Telegram."
    exit 0
  else
    log "ERROR" "Não foi possível entregar a mensagem de teste no Telegram."
    exit 1
  fi
fi

# --- Trava contra execução simultânea ---
CURRENT_STEP="Aquisição de trava de concorrência"
mkdir -p "$(dirname "$LOCK_FILE")" 2>/dev/null || true
if command -v flock >/dev/null 2>&1; then
  exec 200>"$LOCK_FILE"
  if ! flock -n 200; then
    fail "Outro processo de backup já está em execução (${LOCK_FILE}). Abortando."
  fi
fi

# --- Pré-requisitos ---
CURRENT_STEP="Verificação de pré-requisitos"
for bin in docker rclone; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    fail "Dependência obrigatória ausente: ${bin}"
  fi
done

RCLONE_BASE_ARGS=()
if [[ -n "$RCLONE_CONFIG" ]]; then
  RCLONE_BASE_ARGS+=(--config "$RCLONE_CONFIG")
fi

RCLONE_COMMON_ARGS=("${RCLONE_BASE_ARGS[@]}")
if [[ -n "$RCLONE_BWLIMIT" ]]; then
  RCLONE_COMMON_ARGS+=(--bwlimit "$RCLONE_BWLIMIT")
fi
if [[ "$DRY_RUN" == "true" ]]; then
  RCLONE_COMMON_ARGS+=(--dry-run)
fi

REMOTE_ROOT="${RCLONE_REMOTE}:${RCLONE_BASE_DIR}"

# Valida se o remote do rclone existe
if ! rclone "${RCLONE_BASE_ARGS[@]}" listremotes 2>/dev/null | grep -Fxq "${RCLONE_REMOTE}:"; then
  fail "Remote rclone '${RCLONE_REMOTE}:' não encontrado. Configure com 'rclone config'."
fi

# Valida se o container PostgreSQL está ativo e saudável
PG_RUNNING="$(docker inspect -f '{{.State.Running}}' "$PG_CONTAINER" 2>/dev/null || echo "false")"
if [[ "$PG_RUNNING" != "true" ]]; then
  fail "Container PostgreSQL '${PG_CONTAINER}' não está em execução."
fi
docker exec "$PG_CONTAINER" pg_isready -U "$PG_USER" -d "$PG_DB" >/dev/null

LOCAL_PG_DIR="${LOCAL_BACKUP_DIR}/postgres"
mkdir -p "$LOCAL_PG_DIR"

if [[ "$DRY_RUN" == "true" ]]; then
  log "INFO" "===== INICIANDO BACKUP VETARO (MODO DRY-RUN) ====="
else
  log "INFO" "===== INICIANDO BACKUP DIÁRIO VETARO ====="
fi

# --- 1. Dump do PostgreSQL (formato custom comprimido, sem -t) ---
CURRENT_STEP="Dump do PostgreSQL (${PG_DB})"
DUMP_FILENAME="${PG_DB}_${TIMESTAMP}.dump"
DUMP_PATH="${LOCAL_PG_DIR}/${DUMP_FILENAME}"
DUMP_TMP="${DUMP_PATH}.tmp"

log "INFO" "Gerando dump do PostgreSQL (${PG_CONTAINER}/${PG_DB})..."
docker exec -i "$PG_CONTAINER" \
  pg_dump -U "$PG_USER" -d "$PG_DB" --format=custom --compress=6 \
  > "$DUMP_TMP"

DUMP_BYTES="$(stat -c%s "$DUMP_TMP" 2>/dev/null || wc -c < "$DUMP_TMP")"
if (( DUMP_BYTES < 512 )); then
  fail "Dump gerado suspeitamente pequeno (${DUMP_BYTES} bytes). Abortando."
fi

# --- 2. Validação de integridade do dump ---
CURRENT_STEP="Validação de integridade do dump PostgreSQL"
log "INFO" "Validando integridade do dump com pg_restore --list..."
TABLE_OBJECTS="$(docker exec -i "$PG_CONTAINER" pg_restore --list < "$DUMP_TMP" | grep -c 'TABLE DATA' || true)"
DUMP_SIZE_HUMAN="$(du -h "$DUMP_TMP" | awk '{print $1}')"
log "INFO" "Dump validado com sucesso: ${DUMP_FILENAME} (${DUMP_SIZE_HUMAN}, ${TABLE_OBJECTS} tabelas com dados)."

if [[ "$DRY_RUN" == "true" ]]; then
  UPLOAD_TARGET="$DUMP_TMP"
else
  mv "$DUMP_TMP" "$DUMP_PATH"
  DUMP_TMP=""
  UPLOAD_TARGET="$DUMP_PATH"
fi

# --- 3. Envio do dump do PostgreSQL para o Google Drive ---
CURRENT_STEP="Upload do dump PostgreSQL para Google Drive"
log "INFO" "Enviando ${DUMP_FILENAME} para ${REMOTE_ROOT}/postgres/ ..."
rclone "${RCLONE_COMMON_ARGS[@]}" copy "$UPLOAD_TARGET" "${REMOTE_ROOT}/postgres/" \
  --retries 3 \
  --low-level-retries 10 \
  --stats-one-line \
  --stats 0 2>&1 | while IFS= read -r line; do
    if [[ -n "$line" ]]; then
      log "INFO" "[rclone/pg] $line"
    fi
  done

# Em dry-run, remove o dump temporário após testar o rclone
if [[ "$DRY_RUN" == "true" && -f "$UPLOAD_TARGET" ]]; then
  rm -f "$UPLOAD_TARGET"
  DUMP_TMP=""
fi

# --- Função auxiliar: sync incremental de volume Docker com histórico de 30d ---
LAST_SYNC_SUMMARY=""
sync_docker_volume() {
  local volume_name="$1"
  local subdir="$2"
  local label="$3"

  CURRENT_STEP="Sync do volume ${volume_name} (${label})"
  local mountpoint
  mountpoint="$(docker volume inspect --format '{{ .Mountpoint }}' "$volume_name" 2>/dev/null || true)"

  if [[ -z "$mountpoint" || ! -d "$mountpoint" ]]; then
    fail "Volume Docker '${volume_name}' não encontrado ou mountpoint inacessível."
  fi
  if [[ ! -r "$mountpoint" ]]; then
    fail "Sem permissão de leitura em '${mountpoint}'. Execute o backup como root."
  fi

  local vol_size vol_files
  vol_size="$(du -sh "$mountpoint" 2>/dev/null | awk '{print $1}')"
  vol_files="$(find "$mountpoint" -type f 2>/dev/null | wc -l | tr -d ' ')"

  log "INFO" "Sincronizando ${label} (${vol_files} arquivos, ${vol_size}) para ${REMOTE_ROOT}/${subdir}/atual ..."
  rclone "${RCLONE_COMMON_ARGS[@]}" sync "$mountpoint" "${REMOTE_ROOT}/${subdir}/atual" \
    --backup-dir "${REMOTE_ROOT}/${subdir}/historico/${DATE_TAG}" \
    --fast-list \
    --transfers 4 \
    --checkers 8 \
    --retries 3 \
    --low-level-retries 10 \
    --stats-one-line \
    --stats 0 2>&1 | while IFS= read -r line; do
      if [[ -n "$line" ]]; then
        log "INFO" "[rclone/${subdir}] $line"
      fi
    done

  LAST_SYNC_SUMMARY="${vol_files} arq. (${vol_size})"
}

UPLOADS_SUMMARY="desativado"
if [[ "$BACKUP_UPLOADS" == "true" ]]; then
  sync_docker_volume "$UPLOADS_VOLUME" "uploads" "Uploads"
  UPLOADS_SUMMARY="$LAST_SYNC_SUMMARY"
fi

OUTPUTS_SUMMARY="desativado"
if [[ "$BACKUP_OUTPUTS" == "true" ]]; then
  sync_docker_volume "$OUTPUTS_VOLUME" "outputs" "Outputs"
  OUTPUTS_SUMMARY="$LAST_SYNC_SUMMARY"
fi

# --- 4. Limpeza por retenção (7 dias local / 30 dias Google Drive) ---
CURRENT_STEP="Limpeza de backups antigos (retenção)"
if [[ "$DRY_RUN" == "true" ]]; then
  log "INFO" "[DRY-RUN] Simulando limpeza local (>${LOCAL_RETENTION_DAYS}d) e remota (>${REMOTE_RETENTION_DAYS}d)..."
else
  log "INFO" "Aplicando retenção local (${LOCAL_RETENTION_DAYS} dias) em ${LOCAL_PG_DIR}..."
  find "$LOCAL_PG_DIR" -maxdepth 1 -type f \( -name "*.dump" -o -name "*.sql.gz" \) \
    -mtime +"$LOCAL_RETENTION_DAYS" -delete
fi

cleanup_remote_dir() {
  local remote_path="$1"
  local remove_empty_dirs="$2"

  if rclone "${RCLONE_BASE_ARGS[@]}" lsf "$remote_path" >/dev/null 2>&1; then
    log "INFO" "Aplicando retenção remota (>${REMOTE_RETENTION_DAYS}d) em ${remote_path}..."
    rclone "${RCLONE_COMMON_ARGS[@]}" delete "$remote_path" \
      --min-age "${REMOTE_RETENTION_DAYS}d" \
      --drive-use-trash=false \
      --retries 3
    if [[ "$remove_empty_dirs" == "true" ]]; then
      rclone "${RCLONE_COMMON_ARGS[@]}" rmdirs "$remote_path" --leave-root --drive-use-trash=false 2>/dev/null || true
    fi
  fi
}

cleanup_remote_dir "${REMOTE_ROOT}/postgres" "false"
if [[ "$BACKUP_UPLOADS" == "true" ]]; then
  cleanup_remote_dir "${REMOTE_ROOT}/uploads/historico" "true"
fi
if [[ "$BACKUP_OUTPUTS" == "true" ]]; then
  cleanup_remote_dir "${REMOTE_ROOT}/outputs/historico" "true"
fi

# --- 5. Checagem de espaço em disco na VPS e resumo ---
CURRENT_STEP="Verificação de disco e notificação final"
DISK_USED_PCT="$(df -P "$LOCAL_BACKUP_DIR" | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
DISK_AVAIL="$(df -hP "$LOCAL_BACKUP_DIR" | awk 'NR==2 {print $4}')"
LOCAL_COUNT="$(find "$LOCAL_PG_DIR" -maxdepth 1 -type f -name "*.dump" 2>/dev/null | wc -l | tr -d ' ')"

END_EPOCH="$(date +%s)"
DURATION_SEC="$((END_EPOCH - START_EPOCH))"

DISK_WARNING_LINE=""
FORCE_NOTIFY="false"
if (( DISK_USED_PCT >= DISK_WARN_PERCENT )); then
  DISK_WARNING_LINE="
⚠️ ALERTA DE DISCO: partição da VPS em ${DISK_USED_PCT}% (${DISK_AVAIL} livres)!"
  FORCE_NOTIFY="true"
  log "WARN" "Disco da VPS atingiu ${DISK_USED_PCT}% (limite ${DISK_WARN_PERCENT}%)."
fi

log "INFO" "===== BACKUP CONCLUÍDO COM SUCESSO em ${DURATION_SEC}s ====="

if [[ "$TELEGRAM_NOTIFY_ON_SUCCESS" == "true" || "$FORCE_NOTIFY" == "true" ]]; then
  MODE_TAG=""
  if [[ "$DRY_RUN" == "true" ]]; then
    MODE_TAG="[DRY-RUN] "
  fi

  SUMMARY_MSG="✅ ${MODE_TAG}Backup concluído — ${ENVIRONMENT_LABEL}
Servidor: ${HOSTNAME_LABEL}
Data: ${HUMAN_DATE}
Duração: ${DURATION_SEC}s

🗄️ PostgreSQL: ${DUMP_SIZE_HUMAN} (${TABLE_OBJECTS} tabelas)
📁 Uploads: ${UPLOADS_SUMMARY}
📄 Outputs: ${OUTPUTS_SUMMARY}
☁️ Destino: ${REMOTE_ROOT} (retenção ${REMOTE_RETENTION_DAYS}d)
💾 Disco VPS: ${DISK_USED_PCT}% usado (${DISK_AVAIL} livre | ${LOCAL_COUNT} dumps locais)${DISK_WARNING_LINE}"

  send_telegram "$SUMMARY_MSG" || true
fi
