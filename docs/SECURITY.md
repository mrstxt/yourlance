# Security Checklist

## Implemented

- Management API endpoints require an admin JWT bearer token.
- Login credentials come from deployment environment variables, not source code.
- Telegram webhook validates `X-Telegram-Bot-Api-Secret-Token`.
- Production refuses an unprotected Telegram webhook.
- Production health is degraded when auth or persistent PostgreSQL is missing.
- Request payloads have basic length validation.
- CORS uses an explicit allowlist.
- Secrets and Telegram session files are ignored by Git/Vercel uploads.
- Bot notification failures do not make Telegram replay an already stored lead.

## Before every production deployment

- Generate a unique `SECRET_KEY` with at least 32 characters.
- Use a long, unique `ADMIN_PASSWORD` and protect the Vercel account with MFA.
- Revoke any token that was ever committed to Git. Removing it from the latest file is not enough.
- Set a unique `TELEGRAM_WEBHOOK_SECRET` and pass it to Telegram `setWebhook`.
- Use hosted PostgreSQL with TLS; never use Vercel's ephemeral filesystem as persistent storage.
- Review Vercel Preview environment variables and Deployment Protection settings.
- Limit bot group permissions to what is actually required.

## Product/security work still required before multi-user SaaS

This code is a protected single-admin MVP, not yet a multi-tenant SaaS authentication system.

- Add real users/workspaces and per-owner row-level authorization.
- Hash user passwords with Argon2 if credentials move from environment variables into the database.
- Add distributed login/send rate limits (Redis or an API gateway).
- Add database migrations and encrypted secret storage.
- Add audit logs, data export/deletion and retention controls.
- Add monitoring/alerting and backup restore tests.
- Require explicit consent before connecting any personal Telegram account.
- Never collect Telegram OTP/passwords in the web app.
- Do not scrape public groups/channels at scale.
- Do not use Telegram message content for AI training without separate consent.
