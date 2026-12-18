#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONF_FILE="${1:-$SCRIPT_DIR/server.env.conf}"

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Ejecuta este script con sudo: sudo bash $0" >&2
  exit 1
fi

if [[ ! -f "$CONF_FILE" ]]; then
  echo "[ERROR] No se encontró el archivo de configuración: $CONF_FILE" >&2
  echo "Copia server.env.conf.example a server.env.conf y edita las contraseñas." >&2
  exit 1
fi

# shellcheck disable=SC1090
source "$CONF_FILE"

if [[ "$POSTGRES_PASSWORD" == "CAMBIA_"* || "$AUTH_SECRET" == "CAMBIA_"* || "$INITIAL_ADMIN_PASSWORD" == "CAMBIA_"* ]]; then
  echo "[ERROR] Cambia las contraseñas de ejemplo en $CONF_FILE antes de continuar." >&2
  exit 1
fi

echo "=== [1/8] Verificando memoria Swap ==="
CURRENT_SWAP_BYTES=$(swapon --bytes --noheadings --show=SIZE 2>/dev/null | awk '{s+=$1} END {print s+0}')
TARGET_SWAP_BYTES=$((SWAP_SIZE_GB * 1024 * 1024 * 1024))
if (( CURRENT_SWAP_BYTES < TARGET_SWAP_BYTES )) && [[ ! -f /swapfile ]]; then
  fallocate -l "${SWAP_SIZE_GB}G" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  echo "Swap de ${SWAP_SIZE_GB}G creado y activado."
else
  echo "Swap ya configurado ($(free -h | awk '/Swap:/ {print $2}'))."
fi

echo "=== [2/8] Instalando dependencias base (PostgreSQL, Nginx, Docker, Git) ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y postgresql nginx docker.io git curl wget gnupg ca-certificates

if ! command -v node >/dev/null 2>&1 || (( $(node -v | sed 's/v\([0-9]*\).*/\1/') < 20 )); then
  echo "Instalando Node.js 22 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

systemctl enable --now postgresql
systemctl enable --now docker
systemctl enable --now nginx

if [[ "${CONFIGURE_UFW:-true}" == "true" ]] && command -v ufw >/dev/null 2>&1; then
  ufw allow 22/tcp >/dev/null || true
  ufw allow 80/tcp >/dev/null || true
  ufw allow 8042/tcp >/dev/null || true
  ufw allow 4242/tcp >/dev/null || true
  ufw --force enable >/dev/null || true
fi

echo "=== [3/8] Configurando PostgreSQL (${POSTGRES_DB}) ==="
su - postgres -c "psql -c \"ALTER USER postgres WITH PASSWORD '${POSTGRES_PASSWORD}';\"" >/dev/null
DB_EXISTS=$(su - postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='${POSTGRES_DB}'\"")
if [[ "$DB_EXISTS" != "1" ]]; then
  su - postgres -c "psql -c \"CREATE DATABASE ${POSTGRES_DB};\"" >/dev/null
fi

echo "=== [4/8] Configurando Orthanc + Stone Web Viewer en Docker ==="
mkdir -p "$ORTHANC_DB_DIR"
if docker ps -a --format '{{.Names}}' | grep -qx 'orthanc'; then
  docker start orthanc >/dev/null
  echo "Contenedor orthanc ya existente iniciado."
else
  docker run -d \
    --name orthanc \
    --restart always \
    -p 8042:8042 \
    -p 4242:4242 \
    -v "${ORTHANC_DB_DIR}:/var/lib/orthanc/db" \
    -e STONE_WEB_VIEWER_PLUGIN_ENABLED=true \
    -e DICOM_WEB_PLUGIN_ENABLED=true \
    -e ORTHANC__DICOM_WEB__SERIES_METADATA=Full \
    -e ORTHANC__DICOM_WEB__STUDIES_METADATA=Full \
    -e ORTHANC__STONE_WEB_VIEWER__DATE_FORMAT=DD/MM/YYYY \
    -e ORTHANC__AUTHENTICATION_ENABLED=false \
    -e ORTHANC__REMOTE_ACCESS_ALLOWED=true \
    orthancteam/orthanc:latest >/dev/null
fi

echo "=== [5/8] Descargando / actualizando código en ${INSTALL_DIR} ==="
mkdir -p "$INSTALL_DIR"
if [[ -d "${INSTALL_DIR}/.git" ]]; then
  git -C "$INSTALL_DIR" fetch origin "$REPO_BRANCH"
  git -C "$INSTALL_DIR" checkout "$REPO_BRANCH"
  git -C "$INSTALL_DIR" pull --ff-only origin "$REPO_BRANCH"
elif [[ -d "${SCRIPT_DIR}/../../pacs-backend" && ! -d "${INSTALL_DIR}/pacs-backend" ]]; then
  # Si se ejecuta desde una copia local/USB ya copiada
  cp -a "${SCRIPT_DIR}/../.."/* "$INSTALL_DIR"/
elif [[ ! -d "${INSTALL_DIR}/pacs-backend" ]]; then
  git clone --branch "$REPO_BRANCH" "$REPO_URL" "$INSTALL_DIR"
fi

echo "=== [6/8] Configurando y compilando pacs-backend + pacs-frontend ==="
cat > "${INSTALL_DIR}/pacs-backend/.env" <<EOF
PORT=3001
DATABASE_URL="postgresql://postgres:${POSTGRES_PASSWORD}@localhost:5432/${POSTGRES_DB}?schema=public"
ORTHANC_URL="http://127.0.0.1:8042"
ORTHANC_USER=""
ORTHANC_PASSWORD=""
STAGING_DIR="./storage/staging"
CORS_ORIGIN="*"
MAX_UPLOAD_MB=40
AUTH_SECRET="${AUTH_SECRET}"
INITIAL_ADMIN_USER="${INITIAL_ADMIN_USER}"
INITIAL_ADMIN_PASSWORD="${INITIAL_ADMIN_PASSWORD}"
INITIAL_ADMIN_NAME="${INITIAL_ADMIN_NAME}"
EOF
chmod 600 "${INSTALL_DIR}/pacs-backend/.env"

cat > "${INSTALL_DIR}/pacs-frontend/.env" <<EOF
VITE_API_TARGET="http://localhost:3001"
VITE_API_BASE_URL=""
EOF

export NODE_OPTIONS="--max-old-space-size=1024"

cd "${INSTALL_DIR}/pacs-backend"
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build

cd "${INSTALL_DIR}/pacs-frontend"
npm ci
npm run build
chmod -R a+rX "${INSTALL_DIR}/pacs-frontend/dist"

echo "=== [7/8] Registrando servicio systemd y Nginx ==="
NODE_BIN="$(command -v node)"
cat > /etc/systemd/system/pacs-backend.service <<EOF
[Unit]
Description=RX Dental PACS Backend (NestJS)
After=network.target postgresql.service docker.service
Wants=postgresql.service docker.service

[Service]
Type=simple
WorkingDirectory=${INSTALL_DIR}/pacs-backend
ExecStart=${NODE_BIN} dist/main.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now pacs-backend
systemctl restart pacs-backend

cat > /etc/nginx/sites-available/rx-dental <<EOF
server {
    listen 80 default_server;
    server_name ${DOMAIN_NAME} _;

    client_max_body_size 150M;
    proxy_read_timeout 180s;

    root ${INSTALL_DIR}/pacs-frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location /orthanc-proxy/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF

rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/rx-dental /etc/nginx/sites-enabled/rx-dental
nginx -t
systemctl reload nginx

echo "=== [8/8] Configurando respaldo diario PostgreSQL ==="
mkdir -p "$BACKUP_DIR"
cat > /etc/cron.d/rx-dental-backup <<EOF
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
30 23 * * * root PGPASSWORD='${POSTGRES_PASSWORD}' pg_dump -h localhost -U postgres ${POSTGRES_DB} | gzip > ${BACKUP_DIR}/rx_dental_\$(date +\%F).sql.gz
EOF
chmod 644 /etc/cron.d/rx-dental-backup

echo "Esperando verificación de salud..."
for i in {1..15}; do
  if curl -sf http://127.0.0.1/api/health | grep -q '"status":"ok"'; then
    echo ""
    echo "INSTALACION COMPLETADA CON EXITO"
    echo " - Consulta libre PACS: http://${DOMAIN_NAME}/PACS (o http://IP_SERVIDOR/PACS)"
    echo " - Estación Técnico RX: http://${DOMAIN_NAME}/RX   (usuario: ${INITIAL_ADMIN_USER})"
    exit 0
  fi
  sleep 2
done

echo "[WARN] El servicio arrancó pero /api/health aún no respondió ok. Revisa: journalctl -u pacs-backend -n 40" >&2
exit 1
