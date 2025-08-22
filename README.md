# Wasteland Notes — Self-Destructing Crypto Notes Service

Production-ready split: Frontend (Stellar static) + Backend (Pulsar VPS Docker)

This repository contains everything needed to deploy Wasteland Notes. It includes:

- frontend/ — Vite + React app (static build for Stellar)
- backend/ — Express app, Docker, Redis configuration, systemd example
- scripts/ — deploy helpers: deploy_full.sh, backend/deploy_backend.sh
- INSTALL_FRONTEND.md, INSTALL_BACKEND.md — non-technical quickstarts
- DEPLOYMENT_CHECKLIST.md — handoff checklist for clients

Quick start (developer):

# Frontend (local)
cd frontend
npm ci
npm run dev

# Backend (local)
cd backend
npm ci
npm run dev

# One-command deploy (partial automation)
# Builds frontend, uploads backend to VPS and restarts service
./scripts/deploy_full.sh <VPS_SSH> <REMOTE_PROJECT_PATH>

Security notes:
- Never commit production secrets. Use .env.pulsar for Pulsar VPS and keep it private.
- Use strong SECRET_KEY (32+ chars) and secure REDIS_PASSWORD.

Support: If you'd like fully automated DNS and upload to Stellar, I can add SFTP or provider-specific scripts.

Extras (what I added):
- scripts/deploy_full.sh — builds frontend, packages it, and rsyncs backend to the VPS; restarts systemd service
- backend/deploy_backend.sh — builds Docker image locally and transfers the image tar to the VPS for loading
- backend/.env.pulsar.example — production-ready .env template (placeholders only)
- frontend/.env.stellar.example — template for static hosting environment variables
- backend/nginx_fastnotes.conf — Nginx server file for reverse-proxy + SSL
- backend/docker-compose.prod.yml — production compose file using a Redis container
- backend/systemd_example/wasteland-notes.service — example systemd unit
- backend/README_INSTALL.md and INSTALL_BACKEND.md — install docs for non-developers

How to use deploy_full.sh (example):
./scripts/deploy_full.sh root@1.2.3.4 /home/wasteland/wasteland-notes

It will build the frontend, create a zip, rsync backend files to the target, restart the systemd service, and perform a health check.