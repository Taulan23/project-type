Wasteland Notes — Full Deployment Guide (Hand-off)

This single document summarizes everything a non-developer needs to do to deploy Wasteland Notes with frontend on Namecheap Stellar and backend on Pulsar VPS.

1) Prepare domains
- Domains: fastnotes.pro, www.fastnotes.pro
- For frontend (Stellar) follow Namecheap's docs to point the domain. For backend, create A record pointing to the VPS public IP (api.fastnotes.pro or use the apex with subdomain). Example DNS entries:
  - fastnotes.pro A -> Stellar IP or CNAME per Namecheap
  - www.fastnotes.pro CNAME -> fastnotes.pro
  - api.fastnotes.pro A -> VPS IP

2) Frontend (Stellar)
- On your local machine or CI:
  - cd frontend
  - npm ci
  - edit frontend/.env.stellar.example -> update VITE_API_URL to https://api.fastnotes.pro
  - npm run build
  - zip -r fastnotes-frontend.zip dist/
- On Namecheap Stellar:
  - Login > Hosting List > Manage
  - File Manager > public_html
  - Upload fastnotes-frontend.zip and extract
  - Confirm index.html is visible at root

3) Backend (Pulsar VPS)
- SSH into the VPS and upload the backend folder
- cd /home/<user>/wasteland-notes/backend
- Edit backend/.env.pulsar and replace placeholders with real SECRET_KEY and REDIS_PASSWORD
- sudo chmod +x setup_backend.sh
- sudo ./setup_backend.sh /home/<user>/wasteland-notes/backend
- sudo systemctl start wasteland-notes.service
- Configure nginx and run certbot for Let's Encrypt

4) Verify
- Visit https://fastnotes.pro and open browser console
- Check https://fastnotes.pro/api/health

5) Handover to client
- Provide client with backend/.env.pulsar (securely), systemd file, and instructions. Include backup steps for Redis.

If you want, I can produce an automated one-command deploy script that uses SSH + rsync + remote commands to fully automate the deployment for you. Reply if you'd like that added.