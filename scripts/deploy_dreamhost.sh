#!/usr/bin/env bash
set -euo pipefail

# Deploy the static build to a DreamHost shared hosting account over SSH/rsync.
#
# DreamHost shared hosting does NOT support Node.js or Passenger as a running
# server — Node.js apps require a VPS or Dedicated plan. This app is fully
# static (HTML/CSS/JS + a JSON data file), so it's served directly by Apache,
# which shared hosting fully supports.
#
# Required environment variables:
#   DREAMHOST_SSH   e.g. "myuser@myserver.dreamhost.com"
#   DREAMHOST_PATH  absolute remote path to the domain's web root,
#                   e.g. "/home/myuser/example.com"
# Optional:
#   SSH_PORT        defaults to 22
#   SSH_KEY         path to a private key to use with -i
#
# Usage:
#   DREAMHOST_SSH=myuser@myserver.dreamhost.com \
#   DREAMHOST_PATH=/home/myuser/example.com \
#   ./scripts/deploy_dreamhost.sh

DREAMHOST_SSH="${DREAMHOST_SSH:-dirty_galley@iad1-shared-d12-06.dreamhost.com}"
DREAMHOST_PATH="${DREAMHOST_PATH:-/home/dirty_galley/dirty.shorepound.net}"
SSH_PORT="${SSH_PORT:-22}"

SSH_OPTS=(-p "$SSH_PORT")
if [ -n "${SSH_KEY:-}" ]; then
  SSH_OPTS+=(-i "$SSH_KEY")
fi

echo "Building static site (refreshes inspection data, then vite build)..."
npm ci
npm run build

echo "Syncing dist/ -> ${DREAMHOST_SSH}:${DREAMHOST_PATH}"
rsync -avz --delete \
  -e "ssh ${SSH_OPTS[*]}" \
  dist/ "${DREAMHOST_SSH}:${DREAMHOST_PATH}/"

echo "Deploy complete. Visit your domain to verify."
