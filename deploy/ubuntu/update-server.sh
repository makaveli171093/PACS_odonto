#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="${1:-/opt/rx-dental}"
BRANCH="${2:-main}"

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Ejecuta con sudo: sudo bash $0" >&2
  exit 1
fi

if [[ ! -d "${INSTALL_DIR}/.git" ]]; then
  echo "[ERROR] ${INSTALL_DIR} no es un repositorio Git." >&2
  exit 1
fi

export NODE_OPTIONS="--max-old-space-size=1024"

echo "=== Actualizando código desde GitHub (${BRANCH}) ==="
git -C "$INSTALL_DIR" fetch origin "$BRANCH"
git -C "$INSTALL_DIR" checkout "$BRANCH"
git -C "$INSTALL_DIR" pull --ff-only origin "$BRANCH"

echo "=== Compilando pacs-frontend ==="
cd "${INSTALL_DIR}/pacs-frontend"
npm ci
npm run build
chmod -R a+rX "${INSTALL_DIR}/pacs-frontend/dist"

echo "=== Actualizando pacs-backend y migraciones ==="
cd "${INSTALL_DIR}/pacs-backend"
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build

echo "=== Reiniciando servicios ==="
systemctl restart pacs-backend
systemctl reload nginx

sleep 4
curl -sf http://127.0.0.1/api/health
echo ""
echo "Actualización completada."
