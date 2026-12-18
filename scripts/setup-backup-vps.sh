#!/usr/bin/env bash
# ==============================================================================
# VETARO — Instalador da Rotina Diária de Backup (systemd timer às 03:00 BRT)
# ==============================================================================
# Execute UMA VEZ na VPS como root:
#   sudo bash /var/www/vetaro/scripts/setup-backup-vps.sh
# ==============================================================================

set -Eeuo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "❌ Execute este instalador como root (ex.: sudo bash $0)." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKUP_SCRIPT="${REPO_DIR}/scripts/backup_upa_pet.sh"
RESTORE_SCRIPT="${REPO_DIR}/scripts/restore_upa_pet.sh"
ENV_EXAMPLE="${REPO_DIR}/scripts/backup.env.example"
ENV_TARGET="/etc/vetaro/backup.env"

echo "========================================================"
echo "🛡️  INSTALAÇÃO DO BACKUP DIÁRIO — VETARO (03:00 BRT)"
echo "📍 Repositório: ${REPO_DIR}"
echo "========================================================"

# 1. Valida dependências básicas
for bin in docker curl systemctl; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "❌ Dependência obrigatória ausente: ${bin}" >&2
    exit 1
  fi
done

if ! command -v flock >/dev/null 2>&1; then
  echo "📦 Instalando util-linux (flock)..."
  apt-get update -qq && apt-get install -y -qq util-linux
fi

# 2. Instala rclone caso ainda não esteja presente
if ! command -v rclone >/dev/null 2>&1; then
  echo "📦 Instalando rclone..."
  if ! command -v unzip >/dev/null 2>&1; then
    apt-get update -qq && apt-get install -y -qq unzip
  fi
  if curl -fsSL https://rclone.org/install.sh | bash; then
    echo "✅ rclone instalado via instalador oficial ($(rclone version | head -n 1))."
  else
    echo "⚠️ Instalador oficial do rclone falhou; tentando via apt..."
    apt-get update -qq && apt-get install -y -qq rclone
  fi
else
  echo "✅ rclone já instalado: $(rclone version | head -n 1)"
fi

# 3. Permissões dos scripts
chmod +x "$BACKUP_SCRIPT" "$RESTORE_SCRIPT" "${REPO_DIR}/scripts/setup-backup-vps.sh"

# 4. Diretórios de configuração, backups e logs
mkdir -p /etc/vetaro /var/backups/vetaro/postgres
chmod 700 /etc/vetaro /var/backups/vetaro /var/backups/vetaro/postgres

if [[ ! -f "$ENV_TARGET" ]]; then
  cp "$ENV_EXAMPLE" "$ENV_TARGET"
  chmod 600 "$ENV_TARGET"
  echo "📝 Arquivo de configuração criado em ${ENV_TARGET} (chmod 600)."
else
  chmod 600 "$ENV_TARGET"
  echo "✅ Arquivo ${ENV_TARGET} já existe e foi preservado."
fi

touch /var/log/vetaro-backup.log
chmod 640 /var/log/vetaro-backup.log

# 5. Rotação automática do arquivo de log (logrotate)
if [[ -d /etc/logrotate.d ]]; then
  cat > /etc/logrotate.d/vetaro-backup <<'EOF'
/var/log/vetaro-backup.log {
    weekly
    rotate 8
    compress
    delaycompress
    missingok
    notifempty
    create 640 root adm
}
EOF
  echo "✅ Logrotate configurado em /etc/logrotate.d/vetaro-backup."
fi

# 6. Define expressão OnCalendar para 03:00 Horário de Brasília (UTC-3)
ON_CALENDAR="*-*-* 06:00:00 UTC"
if command -v systemd-analyze >/dev/null 2>&1 && \
   systemd-analyze calendar "*-*-* 03:00:00 America/Sao_Paulo" >/dev/null 2>&1; then
  ON_CALENDAR="*-*-* 03:00:00 America/Sao_Paulo"
elif command -v timedatectl >/dev/null 2>&1 && \
     [[ "$(timedatectl show -p Timezone --value 2>/dev/null || true)" == "America/Sao_Paulo" ]]; then
  ON_CALENDAR="*-*-* 03:00:00"
fi
echo "🕒 Agendamento systemd selecionado: ${ON_CALENDAR}"

# 7. Cria vetaro-backup.service e vetaro-backup.timer
cat > /etc/systemd/system/vetaro-backup.service <<EOF
[Unit]
Description=Vetaro - Backup diario do PostgreSQL, Uploads e Outputs para Google Drive
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=root
WorkingDirectory=${REPO_DIR}
ExecStart=/usr/bin/env bash ${BACKUP_SCRIPT}
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7
StandardOutput=journal
StandardError=journal
SyslogIdentifier=vetaro-backup
EOF

cat > /etc/systemd/system/vetaro-backup.timer <<EOF
[Unit]
Description=Vetaro - Disparo diario de backup as 03:00 (Horario de Brasilia)

[Timer]
OnCalendar=${ON_CALENDAR}
Persistent=true
AccuracySec=1min
Unit=vetaro-backup.service

[Install]
WantedBy=timers.target
EOF

# 8. Ativa timer no systemd
systemctl daemon-reload
systemctl enable --now vetaro-backup.timer

echo ""
echo "========================================================"
echo "✅ TIMER INSTALADO E ATIVO!"
echo "========================================================"
systemctl list-timers --all vetaro-backup.timer --no-pager || true

echo ""
echo "📋 PRÓXIMOS PASSOS (faça uma única vez):"
echo "1) Configure o Google Drive no rclone (use nome 'vetaro_drive' e scope 'drive.file'):"
echo "     rclone config"
echo "   (Na etapa 'Use web browser to automatically authenticate?', escolha 'n' e rode"
echo "    o comando 'rclone authorize' exibido no seu computador Windows com navegador.)"
echo ""
echo "2) Preencha TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID em ${ENV_TARGET}:"
echo "     nano ${ENV_TARGET}"
echo ""
echo "3) Teste o Telegram:"
echo "     bash ${BACKUP_SCRIPT} --test-telegram"
echo ""
echo "4) Teste a simulação (sem alterar o Drive):"
echo "     bash ${BACKUP_SCRIPT} --dry-run"
echo ""
echo "5) Rode o primeiro backup real agora:"
echo "     systemctl start vetaro-backup.service"
echo "     journalctl -u vetaro-backup.service -n 50 --no-pager"
echo ""
echo "6) Valide a restauração em banco temporário (seguro, não afeta produção):"
echo "     bash ${RESTORE_SCRIPT} --test-restore"
echo "========================================================"
