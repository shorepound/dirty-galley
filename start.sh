#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

usage() {
  cat <<-USAGE
Usage: $0 [dev|prod|docker]

Modes:
  dev     Install deps, start server (background) and start Vite dev server (foreground).
  prod    Build frontend, install server deps, and start the server (serves built SPA).
  docker  Build Docker image 'fl-food-inspections:latest'.
USAGE
}

mode="${1:-dev}"

case "$mode" in
  dev)
    echo "[start] running in dev mode"
    echo "[start] installing root deps (if missing)"
    (cd "$ROOT_DIR" && npm install)

    echo "[start] installing server deps"
    (cd "$ROOT_DIR/server" && npm install)

    echo "[start] starting server in background"
    cd "$ROOT_DIR"
    node server/index.js &
    SERVER_PID=$!

    trap 'echo "[start] stopping server ($SERVER_PID)"; kill "$SERVER_PID" 2>/dev/null || true; exit' EXIT INT TERM

    echo "[start] starting frontend (Vite)"
    npm run dev

    ;;
  prod)
    echo "[start] running in prod mode: build frontend and start server"
    cd "$ROOT_DIR"
    npm install
    npm run build

    echo "[start] installing server deps"
    cd "$ROOT_DIR/server"
    npm install --production

    echo "[start] starting server (production)"
    node server/index.js
    ;;
  docker)
    echo "[start] building Docker image"
    cd "$ROOT_DIR"
    docker build -t fl-food-inspections:latest .
    echo "[start] done. Run: docker run -p 4000:4000 fl-food-inspections:latest"
    ;;
  *)
    usage
    exit 1
    ;;
esac
