# Telegram Profile Mode

Profile mode uses Telegram's client API through Telethon. It is different from Bot API.

Use this only for your own Telegram account or for accounts that explicitly consent.
Do not ask users to send OTP codes to the web app. The login flow in this project is a
local CLI command so the code is entered only in your terminal.

## What It Enables

- Send messages from CRM as your Telegram profile.
- Scan groups/channels your profile has joined.
- Turn matching group messages into CRM leads.

## What It Requires

1. Telegram API credentials from `https://my.telegram.org/apps`.
2. A local authorized Telethon session.
3. Profile mode enabled in `backend/.env`.

## Environment

```env
TELEGRAM_API_ID="123456"
TELEGRAM_API_HASH="your-api-hash"
TELEGRAM_USER_SESSION_PATH=".sessions/telegram_user"
TELEGRAM_PROFILE_MODE_ENABLED=true
```

Keep `.sessions/` private. It is ignored by git.

## Login

From the project root:

```bash
cd backend
.venv/bin/python scripts/telegram_login.py
```

Telethon will ask for your phone and Telegram code in the terminal. After login, a session
file is saved locally.

## Check Status

```bash
curl http://127.0.0.1:8000/api/telegram/status
```

Expected profile fields:

```json
{
  "profile_mode_enabled": true,
  "profile_api_configured": true,
  "profile_session_authorized": true
}
```

## Send Message As Profile

```bash
curl -X POST http://127.0.0.1:8000/api/telegram/profile/send \
  -H "Content-Type: application/json" \
  -d '{"peer":"@client_username","text":"Assalomu alaykum, buyurtma bo‘yicha yozgandim."}'
```

`peer` can be a username, phone/contact-resolvable user, group username, or chat ID known
to the Telegram session.

## Scan Recent Group Messages

```bash
curl -X POST "http://127.0.0.1:8000/api/telegram/profile/scan-recent?minutes=10"
```

This scans recent messages from groups your profile can access and stores matched keyword
messages as CRM leads.

## Run Realtime Profile Worker

After login, run this in a separate terminal:

```bash
cd backend
.venv/bin/python scripts/telegram_profile_worker.py
```

This worker listens to your Telegram profile in real time:

- private messages sent to your profile are stored in CRM inbox;
- group messages from groups your profile joined are checked against keywords;
- matching group messages become CRM leads.

Inbox endpoint:

```bash
curl http://127.0.0.1:8000/api/telegram/profile/inbox
```

## Production Note

Vercel serverless is not a good place for long-running user sessions or background Telegram
workers. For profile mode in production, run the backend/worker on a VPS, Railway, Fly.io,
or another always-on service. Keep Vercel for the frontend/API if needed.
