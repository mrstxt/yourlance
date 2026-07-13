# Vercel Deploy

This project is configured as a Vercel monorepo deployment:

- `frontend/` is built as a Vite static app.
- `api/index.py` exposes the FastAPI backend as a Python serverless function.
- `vercel.json` routes `/api/*`, `/health`, `/docs`, and `/openapi.json` to FastAPI.

## 1. Prepare Environment Variables

In Vercel Project Settings -> Environment Variables, add:

```env
APP_NAME=Freelancer CRM
APP_ENV=production
SECRET_KEY=replace-with-a-long-random-secret
ACCESS_TOKEN_EXPIRE_MINUTES=60
BACKEND_CORS_ORIGINS=https://your-vercel-domain.vercel.app
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=replace-with-a-long-random-secret
ENCRYPTION_KEY=replace-with-a-real-encryption-key
```

For the current demo API, `DATABASE_URL` is optional because demo data is in memory.
When real database CRUD is enabled, use a hosted PostgreSQL URL such as Neon, Supabase,
Railway, or Vercel Postgres.

## 2. Import to Vercel

1. Push this repository to GitHub.
2. In Vercel, click `Add New Project`.
3. Import the GitHub repository.
4. Keep Framework Preset as `Other`.
5. Deploy.

Vercel will use `vercel.json` automatically.

## 3. Check URLs

After deploy:

- Frontend: `https://your-domain.vercel.app`
- Health: `https://your-domain.vercel.app/health`
- API docs: `https://your-domain.vercel.app/docs`
- Telegram status: `https://your-domain.vercel.app/api/telegram/status`

## 4. Connect Telegram Webhook

After setting `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET`, call:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -d "url=https://your-domain.vercel.app/api/telegram/webhook" \
  -d "secret_token=$TELEGRAM_WEBHOOK_SECRET"
```

## Notes

Vercel serverless functions are good for the current webhook/API MVP. Long-running Telegram
polling workers should not run on Vercel; use Telegram webhooks or move background workers
to a VPS/Railway/Fly.io service.

