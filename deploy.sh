#!/usr/bin/env bash
set -euo pipefail

# Usage:
#   ./deploy.sh [branch]            # defaults to 'main'
# Environment:
#   DEPLOY_MODE=docker|pm2|node    # defaults to 'pm2' if available, else 'node'
#   APP_DIR=/path/to/app           # defaults to current dir
#   LOG_FILE=/tmp/dirty-galley.log

BRANCH="${1:-main}"
APP_DIR="${APP_DIR:-$(pwd)}"
DEPLOY_MODE="${DEPLOY_MODE:-}"
LOG_FILE="${LOG_FILE:-/tmp/dirty-galley.log}"
CONTAINER_NAME="dirty-galley"
SERVICE_NAME="dirty-galley"

cd "$APP_DIR"
echo "Deploying branch '$BRANCH' in $APP_DIR"

# fetch & reset (if this is a git repo). If not, optionally clone when GIT_URL is set.
if command -v git >/dev/null 2>&1; then
  if [ -d .git ]; then
    echo "Git repo detected — fetching origin/$BRANCH"
    git fetch origin "$BRANCH"
    git checkout "$BRANCH"
    git reset --hard "origin/$BRANCH"
  elif [ -n "${GIT_URL:-}" ]; then
    echo "No git repo found — cloning ${GIT_URL} (branch $BRANCH) into $APP_DIR"
    # clean directory then clone
    rm -rf ./* .??* || true
    git clone --depth 1 --branch "$BRANCH" "$GIT_URL" .
  else
    echo "No git repository found in $APP_DIR and GIT_URL not set — skipping git fetch/reset"
  fi
else
  echo "git not installed; skipping git operations"
fi

# install dependencies
if [ -f package-lock.json ] || [ -f npm-shrinkwrap.json ]; then
  echo "Installing node modules (ci)..."
  npm ci --legacy-peer-deps
else
  echo "Installing node modules (install)..."
  npm install --legacy-peer-deps
fi

# build frontend if build script exists
if npm run | grep -q " build"; then
  echo "Running frontend build..."
  npm run build
fi

# Choose deploy mode automatically if not set
if [ -z "$DEPLOY_MODE" ]; then
  if command -v docker >/dev/null 2>&1 && [ -f Dockerfile ]; then
    DEPLOY_MODE="docker"
  elif command -v pm2 >/dev/null 2>&1 ; then
    DEPLOY_MODE="pm2"
  else
    DEPLOY_MODE="node"
  fi
fi

echo "Selected deploy mode: $DEPLOY_MODE"

# stop existing
stop_node_by_port() {
  # try to kill process listening on 4000
  if command -v lsof >/dev/null 2>&1; then
    PIDS=$(lsof -ti :4000 || true)
    if [ -n "$PIDS" ]; then
      echo "Killing processes on port 4000: $PIDS"
      kill $PIDS || true
    fi
  fi
}

if [ "$DEPLOY_MODE" = "docker" ]; then
  echo "Building Docker image..."
  docker build -t ${CONTAINER_NAME}:latest .
  if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}\$"; then
    echo "Stopping & removing existing container..."
    docker stop ${CONTAINER_NAME} || true
    docker rm ${CONTAINER_NAME} || true
  fi
  echo "Starting container..."
  # Expose 80 and 4000 by default; adjust mapping if you use reverse proxy
  docker run -d --name ${CONTAINER_NAME} -p 80:80 -p 4000:4000 ${CONTAINER_NAME}:latest
elif [ "$DEPLOY_MODE" = "pm2" ]; then
  echo "Using pm2 to start/restart app..."
  if pm2 list | grep -q "${SERVICE_NAME}"; then
    pm2 restart "${SERVICE_NAME}" --update-env || pm2 reload "${SERVICE_NAME}" --update-env
  else
    pm2 start server/index.js --name "${SERVICE_NAME}" --update-env --node-args="--max-old-space-size=512"
  fi
  pm2 save || true
elif [ "$DEPLOY_MODE" = "node" ]; then
  echo "Stopping node on port 4000 (if present)..."
  stop_node_by_port
  echo "Starting node in background, logging to ${LOG_FILE}..."
  nohup node server/index.js > "${LOG_FILE}" 2>&1 &
  sleep 1
else
  echo "Unknown DEPLOY_MODE: $DEPLOY_MODE"
  exit 2
fi

# optional audit fix (uncomment if you want auto-fix)
# echo "Running npm audit fix..."
# npm audit fix --legacy-peer-deps || true

# health check
echo "Waiting a moment for service to become available..."
sleep 2
if command -v curl >/dev/null 2>&1; then
  echo "Backend check: http://localhost:4000/api/inspections?zip=33012&page=1&pageSize=1"
  curl -sS "http://localhost:4000/api/inspections?zip=33012&page=1&pageSize=1" | sed -n '1,3p' || true
fi

echo "Deploy complete."