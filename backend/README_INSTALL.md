# Backend — Install & Run (Detailed)

This document provides step-by-step commands to install and run the backend on a clean Ubuntu/Debian VPS. Use the provided setup_backend.sh for automation.

1) Upload project to VPS
  - scp -r backend/ user@vps:/home/user/wasteland-notes

2) Edit environment
  - cd /home/user/wasteland-notes/backend
  - cp .env.pulsar.example .env.pulsar
  - Edit .env.pulsar and replace SECRET_KEY and REDIS_PASSWORD with secure values

3) Make setup script executable and run
  - sudo chmod +x setup_backend.sh
  - sudo ./setup_backend.sh /home/user/wasteland-notes/backend

4) Start service
  - sudo systemctl start wasteland-notes.service
  - sudo systemctl enable wasteland-notes.service

5) Configure nginx (example provided in backend/nginx_fastnotes.conf)
  - sudo ln -s /home/user/wasteland-notes/backend/nginx_fastnotes.conf /etc/nginx/sites-available/fastnotes
  - sudo ln -s /etc/nginx/sites-available/fastnotes /etc/nginx/sites-enabled/fastnotes
  - sudo nginx -t && sudo systemctl reload nginx

6) Obtain SSL certificate with Certbot
  - sudo certbot --nginx -d fastnotes.pro -d www.fastnotes.pro

7) Verify
  - curl -fsS https://fastnotes.pro/api/health

8) Backups
  - Use redis-cli BGSAVE and copy dump.rdb to backups/
