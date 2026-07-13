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

