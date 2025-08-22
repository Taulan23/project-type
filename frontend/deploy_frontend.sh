#!/usr/bin/env bash
set -euo pipefail

# deploy_frontend.sh
# Usage: ./deploy_frontend.sh /path/to/project
# Builds the frontend and prepares a zip for Namecheap Stellar upload

PROJECT_DIR=${1:-$(pwd)}
BUILD_DIR="${PROJECT_DIR}/dist"
ZIP_NAME="fastnotes-frontend-$(date +%Y%m%d-%H%M%S).zip"

echo "Building frontend in ${PROJECT_DIR}"
cd "${PROJECT_DIR}"

# Ensure dependencies installed
if [ ! -d "node_modules" ]; then
  npm ci
fi

# Build
npm run build

# Prepare _redirects for SPA if using Netlify-like behavior
if [ -f "${PROJECT_DIR}/public/_redirects" ]; then
  echo "_redirects present"
else
  cat > public/_redirects <<'EOF'
/*    /index.html   200
EOF
fi

# Zip build folder
if [ -d "${BUILD_DIR}" ]; then
  zip -r "${ZIP_NAME}" "${BUILD_DIR}"
  echo "Created ${ZIP_NAME}. Upload this archive to Namecheap Stellar panel (File Manager) and extract to public_html/ or the site's root." 
else
  echo "Build failed: ${BUILD_DIR} not found"
  exit 1
fi
