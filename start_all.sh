#!/usr/bin/env bash

# ==============================================================================
# Vision - Cross-Platform Startup Script (Linux / macOS)
# ==============================================================================
# Automatically detects virtual environments, verifies dependencies,
# starts backend and frontend services, waits for readiness, and launches
# the dashboard in your default browser.
# ==============================================================================

set -e

# Resolve project root directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo "  ============================================"
echo "    VISION - Live Intelligence Dashboard"
echo "  ============================================"
echo ""

# ------------------------------------------------------------------------------
# 1. Dependency Checks & Python Virtual Environment Detection
# ------------------------------------------------------------------------------

# Detect Node / npm
if ! command -v npm >/dev/null 2>&1; then
  echo "[-] ERROR: npm is not installed or not in PATH."
  echo "    Please install Node.js (v18+) and try again."
  exit 1
fi

# Detect Python interpreter (priority: backend/.venv -> backend/venv -> .venv -> venv -> system python3)
PYTHON_BIN=""

if [ -x "$SCRIPT_DIR/backend/.venv/bin/python" ]; then
  PYTHON_BIN="$SCRIPT_DIR/backend/.venv/bin/python"
elif [ -x "$SCRIPT_DIR/backend/venv/bin/python" ]; then
  PYTHON_BIN="$SCRIPT_DIR/backend/venv/bin/python"
elif [ -x "$SCRIPT_DIR/.venv/bin/python" ]; then
  PYTHON_BIN="$SCRIPT_DIR/.venv/bin/python"
elif [ -x "$SCRIPT_DIR/venv/bin/python" ]; then
  PYTHON_BIN="$SCRIPT_DIR/venv/bin/python"
elif command -v python3 >/dev/null 2>&1; then
  PYTHON_BIN="$(command -v python3)"
elif command -v python >/dev/null 2>&1; then
  PYTHON_BIN="$(command -v python)"
fi

if [ -z "$PYTHON_BIN" ]; then
  echo "[-] ERROR: Python not found."
  echo "    Please install Python 3.11+ or create backend/.venv"
  exit 1
fi

echo "[+] Using Python interpreter: $PYTHON_BIN"
echo "[+] Node version: $(node -v) | npm version: $(npm -v)"
echo ""

# ------------------------------------------------------------------------------
# 2. Process Cleanup Trap (Graceful Shutdown)
# ------------------------------------------------------------------------------

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  echo "[*] Stopping Vision services..."

  if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "    - Stopping backend (PID: $BACKEND_PID)..."
    kill "$BACKEND_PID" 2>/dev/null || true
  fi

  if [ -n "$FRONTEND_PID" ] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    echo "    - Stopping frontend (PID: $FRONTEND_PID)..."
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi

  # Secondary safeguard for port listeners
  if command -v lsof >/dev/null 2>&1; then
    PID_8000=$(lsof -ti :8000 2>/dev/null || true)
    if [ -n "$PID_8000" ]; then
      kill -9 $PID_8000 2>/dev/null || true
    fi
    PID_3000=$(lsof -ti :3000 2>/dev/null || true)
    if [ -n "$PID_3000" ]; then
      kill -9 $PID_3000 2>/dev/null || true
    fi
  fi

  echo "[+] All services stopped. Goodbye."
  exit 0
}

trap cleanup SIGINT SIGTERM EXIT

# ------------------------------------------------------------------------------
# 3. Start Backend & Frontend Services
# ------------------------------------------------------------------------------

echo "[*] Starting FastAPI Backend on http://localhost:8000 ..."
(
  cd "$SCRIPT_DIR/backend"
  exec "$PYTHON_BIN" -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
) &
BACKEND_PID=$!

echo "[*] Starting Next.js Frontend on http://localhost:3000 ..."
(
  cd "$SCRIPT_DIR/frontend"
  exec npm run dev
) &
FRONTEND_PID=$!

# ------------------------------------------------------------------------------
# 4. Wait for Frontend Readiness and Launch Browser
# ------------------------------------------------------------------------------

URL="http://localhost:3000"
echo "[*] Waiting for frontend to become available at $URL ..."

MAX_ATTEMPTS=30
ATTEMPT=0
READY=false

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
  if command -v curl >/dev/null 2>&1; then
    if curl -s -o /dev/null -w "%{http_code}" "$URL" 2>/dev/null | grep -qE "200|304|307|308"; then
      READY=true
      break
    fi
  else
    sleep 2
    READY=true
    break
  fi
  sleep 1
  ATTEMPT=$((ATTEMPT + 1))
done

if [ "$READY" = true ]; then
  echo "[+] Frontend is ready!"
else
  echo "[!] Frontend is still initializing, launching browser now..."
fi

# Launch browser (detects Brave, xdg-open for Linux, open for macOS)
open_browser() {
  local target_url="$1"

  # Check for Brave Browser first
  if command -v brave-browser >/dev/null 2>&1; then
    brave-browser "$target_url" >/dev/null 2>&1 &
    return
  elif command -v brave >/dev/null 2>&1; then
    brave "$target_url" >/dev/null 2>&1 &
    return
  elif [ -d "/Applications/Brave Browser.app" ] && command -v open >/dev/null 2>&1; then
    open -a "Brave Browser" "$target_url" >/dev/null 2>&1 &
    return
  fi

  # Fallback to system default browser
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$target_url" >/dev/null 2>&1 &
  elif command -v open >/dev/null 2>&1; then
    open "$target_url" >/dev/null 2>&1 &
  elif command -v python3 >/dev/null 2>&1; then
    python3 -m webbrowser "$target_url" >/dev/null 2>&1 &
  else
    echo "[-] Could not detect browser launcher. Please open $target_url manually."
  fi
}

echo "[*] Opening browser at $URL ..."
open_browser "$URL"

echo ""
echo "  --------------------------------------------"
echo "   Vision is running:"
echo "   - Frontend: $URL"
echo "   - Backend:  http://localhost:8000"
echo "   - Docs:     http://localhost:8000/docs"
echo "  --------------------------------------------"
echo "  Logs from both servers are streaming below."
echo "  Press Ctrl+C to stop all servers."
echo ""

# Keep running in foreground and stream logs
wait
