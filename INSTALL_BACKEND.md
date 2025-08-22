# INSTALL_BACKEND.md

Quick steps for non-developers to install the backend on Pulsar VPS

1. Upload the backend folder to the VPS (SCP/FTP)
2. On VPS: cd to backend folder
3. Copy .env.pulsar.example to .env.pulsar and edit secrets
4. Run: sudo chmod +x setup_backend.sh
5. Run: sudo ./setup_backend.sh /home/wasteland/wasteland-notes/backend
6. Start service: sudo systemctl start wasteland-notes.service
7. Configure nginx and run certbot for LetsEncrypt
8. Verify: https://fastnotes.pro/api/health
