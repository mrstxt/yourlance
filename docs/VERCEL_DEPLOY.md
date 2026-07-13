# Vercel'ga to'liq deploy qilish

Loyiha bitta Vercel project sifatida ishlaydi:

- `frontend/` — React + Vite statik ilova;
- `api/index.py` — FastAPI serverless function;
- `backend/` — API, model va servislar;
- hosted PostgreSQL — doimiy ma'lumotlar bazasi.

> Muhim: Vercel filesystem'i doimiy emas. Production'da SQLite ishlatmang. `DATABASE_URL` uchun Neon, Supabase yoki boshqa hosted PostgreSQL kerak.

## 0. Eski Telegram tokenini bekor qiling

Repository'ning oldingi commitida haqiqiy ko'rinishdagi bot token oshkor bo'lgan edi. Token `.env.example` faylidan olib tashlandi, lekin Git tarixida qolishi mumkin.

1. Telegram'da `@BotFather`ni oching.
2. `/revoke` buyrug'i bilan eski tokenni bekor qiling.
3. `/token` orqali yangi token oling.
4. Yangi tokenni faqat Vercel Environment Variables ichiga yozing. Git'ga commit qilmang.

## 1. PostgreSQL yarating

Masalan, Neon'da yangi project/database yarating va connection string oling:

```text
postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
```

Kod oddiy `postgres://` va `postgresql://` URL'larni avtomatik ravishda psycopg 3 formatiga o'tkazadi.

## 2. Kuchli secretlar yarating

Terminalda ikki marta bajaring:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Birinchi qiymatni `SECRET_KEY`, ikkinchisini `TELEGRAM_WEBHOOK_SECRET` sifatida ishlating.

## 3. Vercel Environment Variables

Vercel → Project → Settings → Environment Variables ichiga quyidagilarni Production, Preview va kerak bo'lsa Development uchun kiriting:

```env
APP_NAME=Freelancer CRM
APP_ENV=production
SECRET_KEY=kamida-32-belgili-tasodifiy-secret
ACCESS_TOKEN_EXPIRE_MINUTES=60
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=juda-kuchli-va-noyob-parol
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
BACKEND_CORS_ORIGINS=https://your-domain.vercel.app
TELEGRAM_BOT_TOKEN=BotFather-bergan-yangi-token
TELEGRAM_WEBHOOK_SECRET=tasodifiy-webhook-secret
TELEGRAM_OWNER_USER_ID=telegram-user-id
TELEGRAM_PROFILE_MODE_ENABLED=false
```

`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SECRET_KEY` yoki persistent `DATABASE_URL` sozlanmasa `/health` `503 degraded` qaytaradi. Bu noto'g'ri konfiguratsiya bilan xavfsiz bo'lmagan deploy chiqishining oldini oladi.

`BACKEND_CORS_ORIGINS` bir nechta domen bo'lsa vergul bilan ajratiladi. Frontend va API bitta Vercel domenida ishlasa CORS so'rovi talab qilinmaydi, lekin asosiy production domenni kiritish tavsiya etiladi.

## 4. GitHub'ga push va Vercel import

1. Tuzatilgan fayllarni GitHub repository'ga push qiling.
2. Vercel'da **Add New → Project** ni bosing.
3. Repository'ni import qiling.
4. **Root Directory** repository root bo'lib qolsin; `frontend` qilib o'zgartirmang.
5. Framework Preset'ni **Other** qoldiring.
6. Build/Install/Output maydonlarini qo'lda override qilmang. `vercel.json` ularni belgilaydi.
7. **Deploy** ni bosing.

`vercel.json` frontend va backendni ikkita alohida builder bilan yig'adi:

- `frontend/package.json` → `@vercel/static-build` → `frontend/dist`;
- `api/index.py` → `@vercel/python`.

Python runtime versiyasi `.python-version` orqali 3.12 qilib belgilangan. Vercel API dependency'larini `api/requirements.txt`dan alohida o'rnatadi. Shu sabab frontend uchun npm install buyrug'i Python dependency'larini chetlab o'tmaydi.

## 5. Deploy'ni tekshirish

```bash
curl -i https://YOUR_DOMAIN/health
```

To'g'ri konfiguratsiyada javob:

```json
{
  "status": "ok",
  "checks": {
    "database": "ok",
    "authentication": "configured",
    "persistent_database": "configured"
  }
}
```

Frontend:

```text
https://YOUR_DOMAIN/
```

Admin panelga `ADMIN_EMAIL` va `ADMIN_PASSWORD` bilan kiring.

API docs:

```text
https://YOUR_DOMAIN/docs
```

Himoyalangan endpointlarni Swagger'da sinash uchun avval `/api/auth/login`dan token oling, so'ng **Authorize** maydoniga tokenni kiriting.

## 6. Telegram webhook ulang

Shell'da Vercel'ga kiritgan qiymatlarni vaqtincha o'rnating:

```bash
export TELEGRAM_BOT_TOKEN='YANGI_BOT_TOKEN'
export TELEGRAM_WEBHOOK_SECRET='WEBHOOK_SECRET'
export APP_URL='https://YOUR_DOMAIN'
```

Webhook o'rnatish:

```bash
curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=${APP_URL}/api/telegram/webhook" \
  --data-urlencode "secret_token=${TELEGRAM_WEBHOOK_SECRET}" \
  --data-urlencode 'allowed_updates=["message","business_message"]'
```

Holatini tekshirish:

```bash
curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getWebhookInfo"
```

Botga `/start` yoki `/id` yuboring. Olingan Telegram user ID'ni `TELEGRAM_OWNER_USER_ID`ga yozib, Vercel'da redeploy qiling.

## 7. Vercel'dagi Telegram cheklovi

Vercel uzoq ishlaydigan Telethon user-session worker uchun mos emas. Shu sabab production Vercel deploy'da:

- Bot API webhook ishlaydi;
- botga private yozgan foydalanuvchiga CRM'dan bot nomidan javob berish ishlaydi;
- shaxsiy Telegram profilingiz nomidan yozish va guruhlarni real vaqt kuzatish ishlamaydi.

Shaxsiy profil rejimi kerak bo'lsa `telegram_profile_worker.py`ni VPS/Railway/Fly.io kabi doimiy worker'da, aynan shu PostgreSQL bilan ishga tushiring. Shundagina `TELEGRAM_PROFILE_MODE_ENABLED=true` qiling.

## Muammo topish

- `/health` → `database: unavailable`: `DATABASE_URL`, SSL yoki database firewall'ni tekshiring.
- `/health` → `authentication: not_configured`: `ADMIN_EMAIL`, `ADMIN_PASSWORD` va kamida 32 belgili `SECRET_KEY`ni tekshiring.
- Frontend ochilib API o'rniga HTML qaytsa: Vercel Root Directory repository root ekanini va `vercel.json` deployga tushganini tekshiring.
- Telegram `401` olsa: `setWebhook`dagi `secret_token` bilan Vercel'dagi `TELEGRAM_WEBHOOK_SECRET` bir xil bo'lishi kerak.
- Runtime log `ModuleNotFoundError: No module named 'fastapi'` desa: repository'da `api/requirements.txt` va yangi `vercel.json` borligini tekshiring, keyin **Redeploy → Use existing Build Cache** belgisini o'chirib redeploy qiling.
- Telegram xabar kelmasa: `getWebhookInfo` ichidagi `last_error_message`ni ko'ring va bot guruh privacy/admin sozlamalarini tekshiring.
