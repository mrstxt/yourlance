# Freelancer CRM & Lead Automation System

Telegram-first CRM for freelancers: lead capture, client conversations, project pipeline, deadlines, income/expense tracking, goals, and AI-ready analytics.

## Stack

- Backend: FastAPI, SQLAlchemy, PostgreSQL, Redis-ready background jobs
- Frontend: React + Vite + TypeScript
- Telegram: official Bot API / Telegram Business first, optional user-consented client adapter later
- Security: JWT auth, encrypted secrets, consent-based integrations, audit logs

## Project Layout

```text
backend/   FastAPI API, domain services, Telegram adapters
frontend/  React dashboard
docs/      product and architecture notes
```

## Local Setup

Backend:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

## Vercel Deploy

Vercel deployment files are included:

- `vercel.json`
- `api/index.py`
- root `requirements.txt`

See [docs/VERCEL_DEPLOY.md](docs/VERCEL_DEPLOY.md) for the full deploy steps.

## Telegram Profile Linking

Without Telegram Premium, you can still link your own Telegram profile as the CRM owner.
Send `/id` to your bot, then put the returned ID into `TELEGRAM_OWNER_USER_ID`.

See [docs/PROFILE_LINKING.md](docs/PROFILE_LINKING.md).

For sending messages as your Telegram profile and scanning groups your profile joined, see
[docs/TELEGRAM_PROFILE_MODE.md](docs/TELEGRAM_PROFILE_MODE.md).
