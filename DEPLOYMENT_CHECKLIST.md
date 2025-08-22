Wasteland Notes — Deployment Checklist (Hand-off to client)

Before handing the project to a non-developer, ensure the following are completed:

1) Domains & DNS
- [ ] fastnotes.pro and www.fastnotes.pro registered and accessible
- [ ] A record (or CNAME) for fastnotes.pro pointing to Stellar (frontend) per Namecheap instructions
- [ ] A record for api.fastnotes.pro pointing to Pulsar VPS public IP (or CNAME configured via provider)

2) Backend (Pulsar VPS)
- [ ] Upload project to VPS in /home/<user>/wasteland-notes
- [ ] Edit backend/.env.pulsar with real SECRET_KEY and REDIS_PASSWORD
- [ ] Run sudo ./setup_backend.sh /home/<user>/wasteland-notes/backend
- [ ] Start service: sudo systemctl start wasteland-notes.service
- [ ] Configure nginx with backend/nginx_fastnotes.conf and enable site
- [ ] Obtain SSL cert: sudo certbot --nginx -d fastnotes.pro -d www.fastnotes.pro
- [ ] Verify https://fastnotes.pro/api/health

3) Frontend (Stellar)
- [ ] Update frontend/.env.stellar.example VITE_API_URL to https://api.fastnotes.pro
- [ ] Build the frontend: npm run build
- [ ] Zip and upload dist/ contents to Stellar via File Manager
- [ ] Confirm https://fastnotes.pro loads and frontend can call backend

4) Security & Backups
- [ ] Ensure Redis password is strong and not exposed
- [ ] Schedule redis backups (copy dump to backups/ or use cron)
- [ ] Ensure firewall rules block unwanted ports
- [ ] Rotate SECRET_KEY and credentials if compromised

5) Handover Notes
- Provide client with the following files (in a secure channel):
  - backend/.env.pulsar (with real secrets)
  - backend/redis/redis.conf (if custom)
  - backend/wasteland-notes.service (systemd file)
  - frontend build zip(s)
  - Quick start instructions (INSTALL_BACKEND.md, INSTALL_FRONTEND.md)

6) Support
- Offer 1-2 hours of hand-holding for first deployment to confirm DNS, SSL, and service health

If you want, I can also create a small script to automate DNS record creation for compatible providers or a single-command deploy script for the client. Contact me to add that feature.
