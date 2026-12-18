#!/usr/bin/env bash
# ==============================================================================
# VETARO — Restauração Segura e Teste de Integridade de Backups
# ==============================================================================
# Uso:
#   bash scripts/restore_upa_pet.sh --list
#   bash scripts/restore_upa_pet.sh --test-restore [arquivo_local_ou_nome_remoto]
#   bash scripts/restore_upa_pet.sh --restore-db <arquivo_local_ou_nome_remoto>
#   bash scripts/restore_upa_pet.sh --restore-files
# ==============================================================================

set -Eeuo pipefail
umask 077

CONFIG_FILE="${BACKUP_CONFIG_FILE:-/etc/vetaro/backup.env}"
ACTION=""
TARGET_FILE=""

usage() {
  cat <<'EOF'
Uso: restore_upa_pet.sh [opções] <ação>

Ações:
  --list                         Lista backups locais e no Google Drive
  --test-restore [arquivo]       Restaura o backup (ou o mais recente) em um banco TEMPORÁRIO
                                 isolado para validar integridade sem afetar produção
  --restore-db <arquivo>         Restaura o banco de produção (faz backup prévio + pede confirmação)
  --restore-files                Restaura uploads e outputs do Google Drive para os volumes Docker

Opções:
  --config <arquivo>             Caminho do backup.env (padrão: /etc/vetaro/backup.env)
  -h, --help                     Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config)
      CONFIG_FILE="${2:-}"
      shift 2
      ;;
    --list)
      ACTION="list"
      shift
      ;;
    --test-restore)
      ACTION="test-restore"
      if [[ $# -gt 1 && ! "$2" =~ ^- ]]; then
        TARGET_FILE="$2"
        shift 2
      else
        shift
      fi
      ;;
    --restore-db)
      ACTION="restore-db"
      TARGET_FILE="${2:-}"
      if [[ -z "$TARGET_FILE" ]]; then
        echo "❌ Informe o arquivo .dump (local ou nome no Drive) após --restore-db." >&2
        exit 2
      fi
      shift 2
      ;;
    --restore-files)
      ACTION="restore-files"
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

if [[ -z "$ACTION" ]]; then
  usage
  exit 2
fi

if [[ -f "$CONFIG_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$CONFIG_FILE"
fi

PG_CONTAINER="${PG_CONTAINER:-upa_postgres}"
APP_CONTAINER="${APP_CONTAINER:-upa_app}"
PG_USER="${PG_USER:-upa_user}"
PG_DB="${PG_DB:-upa_pet_db}"
UPLOADS_VOLUME="${UPLOADS_VOLUME:-upa_pet_app_uploads}"
OUTPUTS_VOLUME="${OUTPUTS_VOLUME:-upa_pet_app_outputs}"
RCLONE_REMOTE="${RCLONE_REMOTE:-vetaro_drive}"
RCLONE_BASE_DIR="${RCLONE_BASE_DIR:-Vetaro_Backups}"
RCLONE_CONFIG="${RCLONE_CONFIG:-}"
LOCAL_BACKUP_DIR="${LOCAL_BACKUP_DIR:-/var/backups/vetaro}"

LOCAL_PG_DIR="${LOCAL_BACKUP_DIR}/postgres"
REMOTE_ROOT="${RCLONE_REMOTE}:${RCLONE_BASE_DIR}"

RCLONE_ARGS=()
if [[ -n "$RCLONE_CONFIG" ]]; then
  RCLONE_ARGS+=(--config "$RCLONE_CONFIG")
fi

TMP_DOWNLOAD_DIR=""
TEST_DB_CREATED="false"
TEST_DB_NAME="upa_pet_restore_test"

cleanup() {
  if [[ "$TEST_DB_CREATED" == "true" ]]; then
    echo "🧹 Removendo banco temporário de teste (${TEST_DB_NAME})..."
    docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 \
      -c "DROP DATABASE IF EXISTS \"${TEST_DB_NAME}\";" >/dev/null 2>&1 || true
  fi
  if [[ -n "$TMP_DOWNLOAD_DIR" && -d "$TMP_DOWNLOAD_DIR" ]]; then
    rm -rf "$TMP_DOWNLOAD_DIR" || true
  fi
}
trap cleanup EXIT

resolve_dump_file() {
  local input="$1"

  # 1. Caminho local existente diretamente
  if [[ -n "$input" && -f "$input" ]]; then
    echo "$input"
    return 0
  fi

  # 2. Nome de arquivo presente em LOCAL_PG_DIR
  if [[ -n "$input" && -f "${LOCAL_PG_DIR}/${input}" ]]; then
    echo "${LOCAL_PG_DIR}/${input}"
    return 0
  fi

  # 3. Se vazio, tenta o mais recente local primeiro
  if [[ -z "$input" && -d "$LOCAL_PG_DIR" ]]; then
    local latest_local
    latest_local="$(find "$LOCAL_PG_DIR" -maxdepth 1 -type f -name "*.dump" -printf "%T@ %p\n" 2>/dev/null | sort -rn | head -n 1 | cut -d' ' -f2- || true)"
    if [[ -n "$latest_local" && -f "$latest_local" ]]; then
      echo "$latest_local"
      return 0
    fi
  fi

  # 4. Busca no Google Drive via rclone
  if ! command -v rclone >/dev/null 2>&1; then
    echo "❌ Arquivo não encontrado localmente e rclone não está instalado." >&2
    exit 1
  fi

  local remote_name="$input"
  if [[ -z "$remote_name" ]]; then
    remote_name="$(rclone "${RCLONE_ARGS[@]}" lsf --files-only "${REMOTE_ROOT}/postgres" 2>/dev/null | grep '\.dump$' | sort -r | head -n 1 || true)"
  fi

  if [[ -z "$remote_name" ]]; then
    echo "❌ Nenhum arquivo .dump encontrado localmente nem em ${REMOTE_ROOT}/postgres." >&2
    exit 1
  fi

  TMP_DOWNLOAD_DIR="$(mktemp -d /tmp/vetaro-restore.XXXXXX)"
  echo "☁️ Baixando ${remote_name} do Google Drive..." >&2
  rclone "${RCLONE_ARGS[@]}" copy "${REMOTE_ROOT}/postgres/${remote_name}" "$TMP_DOWNLOAD_DIR" --retries 3 >&2

  local downloaded="${TMP_DOWNLOAD_DIR}/${remote_name}"
  if [[ ! -f "$downloaded" ]]; then
    echo "❌ Falha ao baixar ${remote_name} de ${REMOTE_ROOT}/postgres." >&2
    exit 1
  fi
  echo "$downloaded"
}

case "$ACTION" in
  list)
    echo "========================================================"
    echo "📂 Backups locais (${LOCAL_PG_DIR}):"
    echo "========================================================"
    if [[ -d "$LOCAL_PG_DIR" ]]; then
      ls -lht "$LOCAL_PG_DIR"/*.dump 2>/dev/null || echo "  (nenhum backup local encontrado)"
    else
      echo "  (diretório ainda não existe)"
    fi

    echo ""
    echo "========================================================"
    echo "☁️ Backups no Google Drive (${REMOTE_ROOT}/postgres):"
    echo "========================================================"
    if command -v rclone >/dev/null 2>&1; then
      rclone "${RCLONE_ARGS[@]}" lsl "${REMOTE_ROOT}/postgres" 2>/dev/null | sort -k2,3 -r || echo "  (nenhum backup remoto encontrado)"
    else
      echo "  (rclone não instalado)"
    fi
    ;;

  test-restore)
    DUMP_FILE="$(resolve_dump_file "$TARGET_FILE")"
    echo "🔎 Validando arquivo: ${DUMP_FILE}"
    docker exec -i "$PG_CONTAINER" pg_restore --list < "$DUMP_FILE" >/dev/null
    echo "✅ Índice do dump válido."

    echo "🧪 Criando banco temporário isolado (${TEST_DB_NAME})..."
    docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 \
      -c "DROP DATABASE IF EXISTS \"${TEST_DB_NAME}\";" >/dev/null
    docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 \
      -c "CREATE DATABASE \"${TEST_DB_NAME}\";" >/dev/null
    TEST_DB_CREATED="true"

    echo "⏳ Restaurando dump no banco temporário..."
    docker exec -i "$PG_CONTAINER" pg_restore \
      -U "$PG_USER" \
      -d "$TEST_DB_NAME" \
      --no-owner \
      --no-privileges \
      --exit-on-error < "$DUMP_FILE"

    echo "📊 Conferindo tabelas e registros restaurados:"
    docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d "$TEST_DB_NAME" -c "ANALYZE;" >/dev/null
    docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d "$TEST_DB_NAME" -c \
      "SELECT relname AS tabela, n_live_tup AS registros_estimados
       FROM pg_stat_user_tables
       ORDER BY n_live_tup DESC, relname ASC;"

    echo "✅ TESTE DE RESTAURAÇÃO CONCLUÍDO COM SUCESSO! (Produção não foi alterada)"
    ;;

  restore-db)
    DUMP_FILE="$(resolve_dump_file "$TARGET_FILE")"
    echo "🔎 Validando integridade do dump antes de tocar na produção..."
    docker exec -i "$PG_CONTAINER" pg_restore --list < "$DUMP_FILE" >/dev/null
    echo "✅ Arquivo válido: ${DUMP_FILE}"

    echo ""
    echo "⚠️ ATENÇÃO: Esta operação vai SOBRESCREVER o banco de produção '${PG_DB}'!"
    echo "   Um backup de segurança prévio será salvo antes da restauração."
    read -r -p "Digite exatamente 'RESTAURAR PRODUCAO' para continuar: " CONFIRM
    if [[ "$CONFIRM" != "RESTAURAR PRODUCAO" ]]; then
      echo "Operação cancelada pelo usuário."
      exit 1
    fi

    mkdir -p "$LOCAL_PG_DIR"
    SAFETY_DUMP="${LOCAL_PG_DIR}/pre_restore_$(TZ='America/Sao_Paulo' date +%Y-%m-%d_%H%M%S).dump"
    echo "🛡️ Gerando dump de segurança prévio em ${SAFETY_DUMP}..."
    docker exec -i "$PG_CONTAINER" pg_dump -U "$PG_USER" -d "$PG_DB" --format=custom --compress=6 > "$SAFETY_DUMP"

    echo "⏸️ Parando container da aplicação (${APP_CONTAINER}) temporariamente..."
    docker stop "$APP_CONTAINER" >/dev/null 2>&1 || true

    echo "🔌 Encerrando conexões ativas no banco ${PG_DB}..."
    docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 -c \
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${PG_DB}' AND pid <> pg_backend_pid();" >/dev/null

    echo "⏳ Restaurando banco ${PG_DB}..."
    docker exec -i "$PG_CONTAINER" pg_restore \
      -U "$PG_USER" \
      -d "$PG_DB" \
      --clean \
      --if-exists \
      --no-owner \
      --no-privileges \
      --exit-on-error < "$DUMP_FILE"

    echo "▶️ Subindo container da aplicação (${APP_CONTAINER})..."
    docker start "$APP_CONTAINER" >/dev/null
    sleep 4
    curl -fsS http://localhost:3000/health && echo "" || echo "⚠️ Verifique os logs do container ${APP_CONTAINER}."
    echo "✅ RESTAURAÇÃO DO BANCO CONCLUÍDA! Backup prévio mantido em: ${SAFETY_DUMP}"
    ;;

  restore-files)
    echo "⚠️ Esta operação vai copiar arquivos do Google Drive (${REMOTE_ROOT}) para os volumes Docker:"
    echo "   - ${UPLOADS_VOLUME}"
    echo "   - ${OUTPUTS_VOLUME}"
    echo "   (Usa 'rclone copy': restaura arquivos ausentes/atualizados sem apagar arquivos locais extras.)"
    read -r -p "Digite exatamente 'RESTAURAR ARQUIVOS' para continuar: " CONFIRM
    if [[ "$CONFIRM" != "RESTAURAR ARQUIVOS" ]]; then
      echo "Operação cancelada pelo usuário."
      exit 1
    fi

    for pair in "${UPLOADS_VOLUME}:uploads" "${OUTPUTS_VOLUME}:outputs"; do
      vol="${pair%%:*}"
      sub="${pair##*:}"
      mp="$(docker volume inspect --format '{{ .Mountpoint }}' "$vol" 2>/dev/null || true)"
      if [[ -z "$mp" || ! -d "$mp" ]]; then
        echo "❌ Volume '${vol}' não encontrado." >&2
        exit 1
      fi
      echo "☁️ Restaurando ${REMOTE_ROOT}/${sub}/atual -> ${mp} ..."
      rclone "${RCLONE_ARGS[@]}" copy "${REMOTE_ROOT}/${sub}/atual" "$mp" --retries 3 --progress
    done

    echo "✅ RESTAURAÇÃO DOS VOLUMES CONCLUÍDA!"
    ;;
esac
