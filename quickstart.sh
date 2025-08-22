#!/bin/bash
set -e

echo "Wasteland Notes - Quickstart"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: node is required"
  exit 1
fi

if [ ! -f package.json ]; then
  echo "Error: run this script from repository root"
  exit 1
fi

echo "Installing production dependencies..."
npm ci --only=production || true

echo "Starting server..."
node server-production.js &

echo "Server started on http://localhost:3000"
