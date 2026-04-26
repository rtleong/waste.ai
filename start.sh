#!/usr/bin/env bash
# Boot backend (port 8000) and frontend (port 5173) together.
set -e
cd "$(dirname "$0")"

if [ ! -d backend/.venv ]; then
  echo "→ Setting up Python venv…"
  python3 -m venv backend/.venv
  backend/.venv/bin/pip install -q -r backend/requirements.txt
fi
if [ ! -f backend/.env ]; then
  cp backend/.env.example backend/.env
  echo "→ Created backend/.env (no API key — running canned mode)."
fi
if [ ! -d frontend/node_modules ]; then
  echo "→ Installing frontend deps…"
  (cd frontend && npm install --silent)
fi

echo "→ Starting backend on :8000 and frontend on :5173"
( cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000 ) &
BACK=$!
trap "kill $BACK 2>/dev/null" EXIT
( cd frontend && npm run dev )
