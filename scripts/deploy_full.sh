#!/usr/bin/env bash
set -euo pipefail

# deploy_full.sh
# One-command deploy helper for non-developers.
# Usage: ./scripts/deploy_full.sh <VPS_USER>@<VPS_HOST> /remote/path/to/project [--frontend-only] [--backend-only]
# Example: ./scripts/deploy_full.sh root@1.2.3.4 /home/wasteland/wasteland-notes

# What it does:
# - Builds frontend (npm ci && npm run build)
# - Creates a zip of the frontend dist/
# - Rsyncs backend files to the VPS remote path
# - Rsyncs frontend zip to the Stellar/remote or instructs manual upload
# - Restarts systemd service on VPS
# - Runs basic health check

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <VPS_SSH> <REMOTE_PROJECT_PATH> [--frontend-only] [--backend-only]"
  exit 1
fi

VPS_SSH="$1"
REMOTE_PATH="$2"
MODE="full"
if [ "${3:-}" = "--frontend-only" ]; then
  MODE="frontend"
fi
if [ "${3:-}" = "--backend-only" ]; then
  MODE="backend"
fi

# Local paths
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ROOT_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
FRONTEND_DIR="$ROOT_DIR/frontend"
BACKEND_DIR="$ROOT_DIR/backend"
BUILD_DIR="$FRONTEND_DIR/dist"
ZIP_NAME="fastnotes-frontend-$(date +%Y%m%d-%H%M%S).zip"

# Health check helper
function check_health() {
  local url="$1"
  echo "Checking health at ${url}..."
  if curl -fsS --max-time 10 "$url" >/dev/null; then
    echo "Health check OK"
    return 0
  else
    echo "Health check failed"
    return 1
  fi
}

# Build frontend
if [ "$MODE" = "full" ] || [ "$MODE" = "frontend" ]; then
  echo "Building frontend..."
  cd "$FRONTEND_DIR"
  if [ ! -d node_modules ]; then
    echo "Installing frontend dependencies (npm ci)..."
    npm ci
  fi
  npm run build

  if [ ! -d "$BUILD_DIR" ]; then
    echo "Build output not found: $BUILD_DIR"
    exit 1
  fi

  echo "Creating frontend zip: $ZIP_NAME"
  cd "$FRONTEND_DIR"
  zip -r "$ROOT_DIR/$ZIP_NAME" dist >/dev/null
  echo "Frontend zip created: $ROOT_DIR/$ZIP_NAME"
fi

# Sync backend
if [ "$MODE" = "full" ] || [ "$MODE" = "backend" ]; then
  echo "Syncing backend to ${VPS_SSH}:${REMOTE_PATH}..."
  rsync -avz --delete --exclude 'node_modules' --exclude '.env.pulsar' "$BACKEND_DIR/" "${VPS_SSH}:${REMOTE_PATH}/backend/"

  echo "Copying docker-compose and service files..."
  rsync -avz "$ROOT_DIR/docker-compose.yml" "${VPS_SSH}:${REMOTE_PATH}/backend/docker-compose.prod.yml"

  echo "Restarting systemd service on VPS..."
  ssh "${VPS_SSH}" sudo systemctl daemon-reload || true
  ssh "${VPS_SSH}" sudo systemctl restart wasteland-notes.service || true
  ssh "${VPS_SSH}" sudo systemctl status wasteland-notes.service --no-pager || true

  # Remote health check
  REMOTE_HEALTH_URL="https://fastnotes.pro/api/health"
  ssh -o ConnectTimeout=10 "${VPS_SSH}" "curl -fsS --max-time 5 ${REMOTE_HEALTH_URL} || echo 'REMOTE_HEALTH_UNAVAILABLE'"
fi

# Upload frontend artifacts (Zipping and instructing upload to Stellar)
if [ "$MODE" = "full" ] || [ "$MODE" = "frontend" ]; then
  echo "Frontend zip located at: $ROOT_DIR/$ZIP_NAME"
  echo "You can upload this zip to Namecheap Stellar File Manager (public_html/) and extract it."
  echo "If you want me to push directly to a server or storage, provide SFTP credentials or a target host."
fi

# Local health check
if [ "$MODE" = "full" ] || [ "$MODE" = "backend" ]; then
  echo "Performing remote health check (from local machine):"
  if check_health "https://fastnotes.pro/api/health"; then
    echo "Remote service healthy"
  else
    echo "Warning: remote health check failed. Please inspect systemd logs on the server."
  fi
fi

echo "Done."
