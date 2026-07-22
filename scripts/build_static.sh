#!/usr/bin/env bash
set -euo pipefail

# Build a fully static release: refreshes the inspection data into public/api,
# then builds the frontend. Vite copies public/ into dist/ automatically, so
# dist/ ends up containing index.html, assets, AND api/inspections + api/counties.
# The resulting dist/ folder can be uploaded as-is to any static web host
# (including DreamHost shared hosting) — no Node.js runtime required to serve it.
#
# Usage: ./scripts/build_static.sh [output-tar]

OUT_TAR=${1:-dirty-dist.tar.gz}

echo "Installing deps..."
npm ci

echo "Building (refreshes public/api, then runs vite build)..."
npm run build

echo "Packaging ${OUT_TAR}"
tar -czf "${OUT_TAR}" -C dist .

echo "Wrote ${OUT_TAR} (contains index.html, assets/, and api/inspections + api/counties)"
