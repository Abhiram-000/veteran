#!/usr/bin/env bash
# One-command local launch for Veteran.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -x .venv/bin/python ]; then
  echo "Creating venv…"
  uv venv .venv
  uv pip install --python .venv/bin/python -r requirements.txt
fi
if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env — add HINDSIGHT_API_KEY before seeding Hindsight."
fi
if [ ! -d frontend/dist ]; then
  (cd frontend && bun install && bun run build)
fi
exec .venv/bin/uvicorn app.main:app --host "${HOST:-127.0.0.1}" --port "${PORT:-8000}"
