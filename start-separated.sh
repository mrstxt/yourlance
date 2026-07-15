#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
VENV_PYTHON="$ROOT_DIR/.venv/bin/python"
CRMLOG="/tmp/be_crm.log"
ADMINLOG="/tmp/be_admin.log"
FELOG="/tmp/fe_vite.log"
FE_ADMIN_LOG="/tmp/fe_admin_vite.log"

echo "═══════════════════════════════════════"
echo "  Yourlance — Serverlarni ishga tushirish"
echo "═══════════════════════════════════════"
echo ""

# 1. Kill old processes
echo "🔄 Eski jarayonlarni tozalash..."
pkill -9 -f "uvicorn app.main:app" 2>/dev/null || true
pkill -9 -f "uvicorn app.admin_main:app" 2>/dev/null || true
pkill -9 -f "vite" 2>/dev/null || true
sleep 2

# 2. Clean DB
echo "🗑️  DB va sessionlarni tozalash..."
rm -f "$BACKEND_DIR/freelancer_crm.db"
rm -f "$BACKEND_DIR/.sessions/"*.session 2>/dev/null || true

# 3. Start CRM Backend (port 8001)
echo "🚀 CRM backend ishga tushyapti (port 8001)..."
cd "$BACKEND_DIR"
PYTHONPATH="$BACKEND_DIR" nohup "$VENV_PYTHON" -m uvicorn app.main:app \
  --host 127.0.0.1 --port 8001 --log-level warning > "$CRMLOG" 2>&1 &
CRM_PID=$!
echo "   PID: $CRM_PID"

# 4. Start Admin Backend (port 8002)
echo "🚀 Admin backend ishga tushyapti (port 8002)..."
PYTHONPATH="$BACKEND_DIR" nohup "$VENV_PYTHON" -m uvicorn app.admin_main:app \
  --host 127.0.0.1 --port 8002 --log-level warning > "$ADMINLOG" 2>&1 &
ADMIN_PID=$!
echo "   PID: $ADMIN_PID"

# 5. Start CRM Frontend (port 5173) — CRM mode
echo "🚀 CRM Frontend ishga tushyapti (port 5173, mode=crm)..."
cd "$FRONTEND_DIR"
nohup npx vite --port 5173 --host 127.0.0.1 --mode crm > "$FELOG" 2>&1 &
CRM_FE_PID=$!
echo "   PID: $CRM_FE_PID"

# 6. Start Admin Frontend (port 5174) — Admin mode
echo "🚀 Admin Frontend ishga tushyapti (port 5174, mode=admin)..."
nohup npx vite --port 5174 --host 127.0.0.1 --mode admin > "$FE_ADMIN_LOG" 2>&1 &
ADMIN_FE_PID=$!
echo "   PID: $ADMIN_FE_PID"

# 7. Wait for backends
echo ""
echo "⏳ Backendlar ishga tushishini kutish..."
sleep 10

# 8. Health checks
CRM_OK=$(curl -s --max-time 3 http://127.0.0.1:8001/health 2>/dev/null || echo "FAILED")
ADMIN_OK=$(curl -s --max-time 3 http://127.0.0.1:8002/health 2>/dev/null || echo "FAILED")
FE_OK=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://127.0.0.1:5173/ 2>/dev/null || echo "FAILED")
FE_ADMIN_OK=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://127.0.0.1:5174/ 2>/dev/null || echo "FAILED")

echo ""
echo "═══════════════════════════════════════"
echo "  ✅ SERVER HOLATI"
echo "═══════════════════════════════════════"
echo "  CRM API  → http://127.0.0.1:8001  $([[ "$CRM_OK" != "FAILED" ]] && echo '✅' || echo '❌') ($CRM_OK)"
echo "  Admin API → http://127.0.0.1:8002  $([[ "$ADMIN_OK" != "FAILED" ]] && echo '✅' || echo '❌') ($ADMIN_OK)"
echo "  CRM Web  → http://127.0.0.1:5173  $([[ "$FE_OK" != "FAILED" ]] && echo '✅' || echo '❌') (HTTP $FE_OK)"
echo "  Admin Web → http://127.0.0.1:5174  $([[ "$FE_ADMIN_OK" != "FAILED" ]] && echo '✅' || echo '❌') (HTTP $FE_ADMIN_OK)"
echo ""

# If failed, show logs
if [[ "$CRM_OK" == "FAILED" ]]; then
  echo "❌ CRM log (5 lines):"
  tail -5 "$CRMLOG" 2>/dev/null || echo "     (no log)"
fi
if [[ "$ADMIN_OK" == "FAILED" ]]; then
  echo "❌ Admin log (5 lines):"
  tail -5 "$ADMINLOG" 2>/dev/null || echo "     (no log)"
fi

echo "═══════════════════════════════════════"
echo "  📌 Kirish:"
echo "  CRM Panel:  http://localhost:5173/  (ro'yxatdan o'tish orqali)"
echo "  Admin Panel: http://localhost:5174/  (admin / admin123)"
echo "  CRM API:     http://localhost:8001/health"
echo "  Admin API:   http://localhost:8002/health"
echo "═══════════════════════════════════════"
