Wasteland Notes — Frontend Deployment (Namecheap Stellar)

This guide shows how to build the static frontend and deploy it to Namecheap Stellar (or any static hosting that accepts a ZIP upload).

Prerequisites:
- Node.js (>=18) and npm installed locally
- Project files on your local machine
- Access to Namecheap account and Stellar hosting

Build steps

1) Install dependencies
- cd frontend
- npm ci

2) Create production build
- npm run build
- The build output will be in the dist/ folder

3) Prepare for upload to Namecheap Stellar
- Create a zip: zip -r fastnotes-frontend.zip dist/
- Also include public/_redirects in the zip to ensure SPA routing works

4) Upload to Namecheap
- Login to your Namecheap account > Hosting List > Manage (for Stellar)
- Open File Manager > public_html (or site root)
- Upload fastnotes-frontend.zip and extract contents into public_html/
- Ensure index.html is in the site root

5) Point domain
- In Namecheap Dashboard, go to Domain List > Manage (fastnotes.pro)
- DNS settings: point A record to Stellar's IP or use Namecheap's instructions for connecting Stellar to your domain. (Stellar may require CNAME or A record depending on plan)
- For www, create CNAME to fastnotes.pro or add www A record as instructed.

6) Test site
- Open https://fastnotes.pro — the static site should load
- Check that API calls point to https://api.fastnotes.pro (backend)

Notes about environment variables
- Frontend is static: no secrets should be embedded.
- Update VITE_API_URL in frontend/.env.stellar.example locally before building if needed.

Rollback and versions
- Keep several builds zipped (fastnotes-frontend-YYYYMMDD.zip) so you can revert by uploading an older archive.

Troubleshooting
- If routing returns 404 on refresh, ensure _redirects or server rewrites are configured.
- Use browser console to check API errors (CORS). If CORS blocks, confirm ALLOWED_ORIGINS in backend .env.pulsar.
