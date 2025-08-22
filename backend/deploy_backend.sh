#!/usr/bin/env bash
set -euo pipefail

# deploy_backend.sh
# Simple helper to build container image locally and push to VPS (requires Docker registry or direct image transfer).
# Usage: ./backend/deploy_backend.sh <VPS_SSH> <REMOTE_PROJECT_PATH>

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <VPS_SSH> <REMOTE_PROJECT_PATH>"
  exit 1
fi

VPS_SSH="$1"
REMOTE_PATH="$2"
ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

# Build image locally
cd "$ROOT_DIR"
docker build -t wasteland-notes:latest -f Dockerfile .

# Save image to tar
IMAGE_TAR="wasteland-notes-image-$(date +%Y%m%d-%H%M%S).tar"
docker save -o "$IMAGE_TAR" wasteland-notes:latest

# Rsync image to VPS
rsync -avz "$IMAGE_TAR" "${VPS_SSH}:${REMOTE_PATH}/backend/"

# Load image on VPS and restart service
ssh "${VPS_SSH}" "docker load -i ${REMOTE_PATH}/backend/${IMAGE_TAR} && sudo systemctl restart wasteland-notes.service"

# Cleanup
rm -f "$IMAGE_TAR"

echo "Backend image transferred and service restarted on ${VPS_SSH}."