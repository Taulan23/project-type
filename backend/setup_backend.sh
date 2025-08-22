#!/usr/bin/env bash
set -euo pipefail

# setup_backend.sh
# Usage: sudo ./setup_backend.sh /path/to/project
# This script prepares a Pulsar VPS (Debian/Ubuntu) to run the backend using docker-compose.

PROJECT_DIR=${1:-$(pwd)}
ENV_FILE="${PROJECT_DIR}/.env.pulsar"
DOCKER_COMPOSE="/usr/local/bin/docker-compose"

echo "Setting up Wasteland Notes backend in: ${PROJECT_DIR}"

# Ensure script run as root
if [ "$EUID" -ne 0 ]; then
  echo "Please run as root or with sudo"
  exit 1
fi

# Install required packages
apt-get update
apt-get install -y apt-transport-https ca-certificates curl gnupg lsb-release software-properties-common

# Install Docker
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com -o get-docker.sh
  sh get-docker.sh
  rm get-docker.sh
fi

# Install docker-compose v2 (plugin) if not present
if ! docker compose version >/dev/null 2>&1; then
  curl -L "https://github.com/docker/compose/releases/download/v2.21.0/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
  chmod +x /usr/local/bin/docker-compose
fi

# Create swap if low memory
MEM_TOTAL_KB=$(grep MemTotal /proc/meminfo | awk '{print $2}')
if [ "$MEM_TOTAL_KB" -lt 2000000 ]; then
  echo "Low RAM detected (<2GB). Creating 1GB swap..."
  fallocate -l 1G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Ensure user 'wasteland' exists
if ! id -u wasteland >/dev/null 2>&1; then
  useradd -m -s /bin/bash wasteland
fi

# Docker group
usermod -aG docker wasteland || true

# Create project and logs dirs
mkdir -p "${PROJECT_DIR}"
mkdir -p "${PROJECT_DIR}/logs"
mkdir -p "${PROJECT_DIR}/redis"

# Create a sample redis.conf with requirepass if not exists
if [ ! -f "${PROJECT_DIR}/redis/redis.conf" ]; then
  cat > "${PROJECT_DIR}/redis/redis.conf" <<'EOF'
bind 0.0.0.0
protected-mode yes
port 6379
requirepass ${REDIS_PASSWORD}
appendonly yes
EOF
fi

# Create .env.pulsar if not exists
if [ ! -f "${ENV_FILE}" ]; then
  cat > "${ENV_FILE}" <<'EOF'
# Fill this file with production values. Never commit real secrets.
NODE_ENV=production
PORT=3000
SECRET_KEY=replace-with-very-long-secret-key-32chars
REDIS_PASSWORD=replace-redis-password
REDIS_URL=redis://:replace-redis-password@127.0.0.1:6379
PRIMARY_DOMAIN=fastnotes.pro
WWW_DOMAIN=www.fastnotes.pro
ALLOWED_ORIGINS=https://fastnotes.pro,https://www.fastnotes.pro
EOF
  echo "Created ${ENV_FILE}. Please edit it and add real secrets before starting the service."
fi

cat > /etc/systemd/system/wasteland-notes.service <<EOF
[Unit]
Description=Wasteland Notes backend (Docker Compose)
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=${PROJECT_DIR}
User=wasteland
ExecStart=/usr/local/bin/docker-compose -f ${PROJECT_DIR}/docker-compose.prod.yml up -d
ExecStop=/usr/local/bin/docker-compose -f ${PROJECT_DIR}/docker-compose.prod.yml down
TimeoutStartSec=120

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable wasteland-notes.service

echo "Setup completed. Edit ${ENV_FILE} and then run:"
echo "  sudo systemctl start wasteland-notes.service"

echo "Remember to secure your Redis password and firewall (ufw)."
