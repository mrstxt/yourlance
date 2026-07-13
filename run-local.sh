#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
ENV_FILE="$BACKEND_DIR/.env"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

PYTHON=""
for cmd in python3 python; do
  if command -v "$cmd" >/dev/null 2>&1 && "$cmd" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)' 2>/dev/null; then
    PYTHON="$cmd"
    break
  fi
done

if [[ -z "$PYTHON" ]]; then
  echo "Xato: Python 3.12+ o'rnatilmagan." >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Xato: Node.js 20+ va npm o'rnatilmagan." >&2
  exit 1
fi

created_env=0
if [[ ! -f "$ENV_FILE" ]]; then
  secret_key="$($PYTHON -c 'import secrets; print(secrets.token_urlsafe(48))')"
  admin_password="$($PYTHON -c 'import secrets; print(secrets.token_urlsafe(18))')"
  webhook_secret="$($PYTHON -c 'import secrets; print(secrets.token_urlsafe(32))')"
  cat >"$ENV_FILE" <<EOF
APP_NAME="Freelancer CRM"
APP_ENV=local
SECRET_KEY="$secret_key"
ACCESS_TOKEN_EXPIRE_MINUTES=60
ADMIN_USERNAME="admin"
ADMIN_EMAIL="admin@local.dev"
ADMIN_PASSWORD="$admin_password"
DATABASE_URL="sqlite:///./freelancer_crm.db"
BACKEND_CORS_ORIGINS="http://localhost:${FRONTEND_PORT},http://127.0.0.1:${FRONTEND_PORT}"
TELEGRAM_BOT_TOKEN=""
TELEGRAM_WEBHOOK_SECRET="$webhook_secret"
TELEGRAM_OWNER_USER_ID=""
ENCRYPTION_KEY=""
TELEGRAM_API_ID=0
TELEGRAM_API_HASH=""
TELEGRAM_USER_SESSION_PATH=".sessions/telegram_user"
TELEGRAM_PROFILE_MODE_ENABLED=false
TELEGRAM_PROFILE_AUTO_REPLY_ENABLED=false
TELEGRAM_PROFILE_AUTO_REPLY_TEXT="Assalomu alaykum! Xabaringizni oldim. Qisqacha talab, muddat va byudjetni yozib yuborsangiz."
EOF
  chmod 600 "$ENV_FILE"
  created_env=1
fi

if [[ ! -x "$ROOT_DIR/.venv/bin/python" ]] && [[ ! -x "$ROOT_DIR/.venv/bin/python3" ]]; then
  echo "[1/4] Python virtual environment yaratilmoqda..."
  "$PYTHON" -m venv "$ROOT_DIR/.venv"
fi

VENV_PYTHON="$ROOT_DIR/.venv/bin/python"
if [[ ! -x "$VENV_PYTHON" ]]; then
  VENV_PYTHON="$ROOT_DIR/.venv/bin/python3"
fi

echo "[2/4] Backend dependency'lari tekshirilmoqda..."
"$VENV_PYTHON" -m pip install -q -r "$BACKEND_DIR/requirements.txt"

echo "[3/4] Frontend dependency'lari tekshirilmoqda..."
npm ci --prefix "$FRONTEND_DIR" --silent

cleanup() {
  trap - EXIT INT TERM
  [[ -n "${frontend_pid:-}" ]] && kill "$frontend_pid" 2>/dev/null || true
  [[ -n "${backend_pid:-}" ]] && kill "$backend_pid" 2>/dev/null || true
  wait "${frontend_pid:-}" "${backend_pid:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[4/4] Backend va frontend ishga tushirilmoqda..."
(
  cd "$BACKEND_DIR"
  exec "$VENV_PYTHON" -m uvicorn app.main:app --host 127.0.0.1 --port "$BACKEND_PORT" --reload
) &
backend_pid=$!

(
  cd "$FRONTEND_DIR"
  exec npm run dev -- --host 127.0.0.1 --port "$FRONTEND_PORT"
) &
frontend_pid=$!

ready=0
for _ in $(seq 1 60); do
  if curl -fsS --max-time 1 "http://127.0.0.1:${BACKEND_PORT}/health" >/dev/null 2>&1 \
    && curl -fsS --max-time 1 "http://127.0.0.1:${FRONTEND_PORT}/" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 0.5
done

if [[ "$ready" -ne 1 ]]; then
  echo "Xato: servislar 30 soniya ichida tayyor bo'lmadi. Yuqoridagi logni tekshiring." >&2
  exit 1
fi

echo
echo "Freelancer CRM ishga tushdi:"
echo "  Frontend: http://127.0.0.1:${FRONTEND_PORT}"
echo "  API docs: http://127.0.0.1:${BACKEND_PORT}/docs"
echo "  Health:   http://127.0.0.1:${BACKEND_PORT}/health"
if [[ "$created_env" -eq 1 ]]; then
  echo "  Login username: admin"
  echo "  Login parol: $admin_password"
  echo "  Bu ma'lumot backend/.env ichiga saqlandi."
else
  echo "  Login ma'lumotlari: backend/.env ichidagi ADMIN_EMAIL va ADMIN_PASSWORD"
fi
echo
echo "To'xtatish uchun Ctrl+C bosing."

wait -n "$backend_pid" "$frontend_pid"
echo "Servislardan biri to'xtadi; qolgan servis ham yopilmoqda." >&2
exit 1
