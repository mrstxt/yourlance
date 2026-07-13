# Freelancer CRM & Lead Automation System

Telegram-first CRM for freelancers: lead capture, private bot conversations, project pipeline, deadlines, finance tracking and analytics.

## Stack

- Backend: FastAPI, SQLAlchemy, PostgreSQL
- Frontend: React, Vite, TypeScript
- Telegram: Bot API webhook; optional consent-based Telethon profile worker outside Vercel
- Security: admin JWT authentication, protected management API, Telegram webhook secret

## Project layout

```text
api/        Vercel Python entrypoint
backend/    FastAPI application, models and Telegram services
frontend/   React dashboard
docs/       setup, deployment and security notes
tests/      API smoke tests
```

## Local setup

Linux/macOS'da bitta buyruq bilan:

```bash
./run-local.sh
```

Script `.venv`, frontend dependency'lari va mavjud bo'lmasa xavfsiz local `backend/.env`ni tayyorlaydi; so'ng backend va frontendni birga ishga tushiradi. Login ma'lumotlari birinchi ishga tushishda terminalda ko'rsatiladi.

Qo'lda ishga tushirish uchun backend:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
cd backend
uvicorn app.main:app --reload
```

Before logging in, set a strong `SECRET_KEY`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`.

Frontend (a second terminal):

```bash
cd frontend
npm ci
npm run dev
```

The Vite dev server proxies `/api` and `/health` to `http://localhost:8000`.

## Tests and production build

```bash
pip install -r requirements-dev.txt
pytest
npm ci --prefix frontend
npm run build
```

## Vercel deploy

The repository includes a production Vercel configuration:

- `vercel.json`
- `api/index.py` and `api/requirements.txt`
- `.python-version`
- root `requirements.txt` and `package.json`
- separate Vercel builders for the Python API and Vite frontend

Production requires a hosted PostgreSQL `DATABASE_URL`; Vercel's filesystem must not be used for persistent SQLite data.

See [docs/VERCEL_DEPLOY.md](docs/VERCEL_DEPLOY.md) for environment variables, deployment, health checks and Telegram webhook setup.

## Important secret notice

An earlier repository commit contained a real-looking Telegram bot token in `.env.example`. It has been removed from the current files, but the old token must be revoked with `@BotFather` before deployment because Git history may still expose it.

## Telegram profile mode

Bot API mode works on Vercel. Personal Telegram profile mode needs the long-running `backend/scripts/telegram_profile_worker.py`, which must run on a VPS/Railway/Fly.io or another always-on service. See [docs/TELEGRAM_PROFILE_MODE.md](docs/TELEGRAM_PROFILE_MODE.md).
