# Railway'da Telegram Profile Worker deploy qilish

## Nima uchun Railway?

**Vercel serverless** doimiy ishlovchi (long-running) worker jarayonlarni qo'llab-quvvatlamaydi.
`telegram_profile_worker.py` — bu Telethon orqali Telegram profilingizga **doimiy ulangan** holda
real vaqt xabarlarni tinglaydigan worker. Uni ishlatish uchun **doimiy server** kerak:

- ✅ **Railway** — eng oson, Vercelga o'xshash, lekin worker'larni qo'llab-quvvatlaydi
- ✅ **Fly.io** — alternativ
- ✅ **VPS (DigitalOcean, Hetzner)** — eng ko'p nazorat

Bu yo'riqnoma **Railway** ga asoslangan.

---

## 1. Railway'da yangi project yaratish

Agar hali Railway hisobingiz bo'lmasa, [railway.app](https://railway.app) ga GitHub orqali kiring.

1. **Railway dashboard** → **New Project** → **Deploy from GitHub repo**
2. Repository'ni tanlang
3. Railway avtomatik ravishda `railway.json` ni topadi va configuratsiyani o'qiydi

> Muhim: Bu **Vercel project** dan alohida bo'ladi. Vercel frontend + API uchun, Railway esa worker uchun.

---

## 2. Environment Variables sozlash

Railway → Project → **Variables** ichiga quyidagilarni kiriting:

```env
APP_ENV=production
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
TELEGRAM_API_ID=123456
TELEGRAM_API_HASH=your-api-hash
TELEGRAM_USER_SESSION_PATH=/app/data/.sessions/telegram_user
TELEGRAM_PROFILE_MODE_ENABLED=true
TELEGRAM_PROFILE_AUTO_REPLY_ENABLED=true
TELEGRAM_PROFILE_AUTO_REPLY_TEXT=Assalomu alaykum! Xabaringizni oldim. Qisqacha talab, muddat va byudjetni yozib yuborsangiz.
TELEGRAM_OWNER_USER_ID=123456789
```

> `TELEGRAM_USER_SESSION_PATH` ni **albatta** Volume mount yo'liga o'zgartiring.
> Masalan: agar Volume `/app/data` ga mount qilingan bo'lsa, path `./sessions/telegram_user` emas,
> balki `/app/data/.sessions/telegram_user` bo'lishi kerak. Shunda session fayl Volume'da saqlanadi.

| Variable | Qiymat | Izoh |
|----------|--------|------|
| `DATABASE_URL` | Neon'dan olingan connection string | Vercel bilan bir xil database |
| `TELEGRAM_API_ID` | my.telegram.org dan | Profil ulanish uchun |
| `TELEGRAM_API_HASH` | my.telegram.org dan | Profil ulanish uchun |
| `TELEGRAM_USER_SESSION_PATH` | `/app/data/.sessions/telegram_user` | Volume'ga yo'naltirilgan |
| `TELEGRAM_PROFILE_MODE_ENABLED` | `true` | Profil rejimini yoqish |
| `TELEGRAM_PROFILE_AUTO_REPLY_ENABLED` | `true` | Avtomatik javob berish |
| `TELEGRAM_OWNER_USER_ID` | Sizning Telegram user ID | Admin ID |

**DATABASE_URL muhim:** Worker Vercel bilan **bir xil Neon PostgreSQL** ga ulanishi kerak.
Shunda Vercel API va Railway worker bir xil ma'lumotlarni ko'radi.

---

## 3. Volume (Doimiy xotira) sozlash

Railway container'lari **ephemeral** — qayta ishga tushganda barcha fayllar o'chadi.
Telethon session fayli doimiy saqlanishi uchun **Volume** kerak.

1. Railway dashboard → **Project** → **Storage** tab
2. **Create Volume** → nom: `telegram-sessions`
3. Mount path: `/app/data`
4. Volume'ni worker service'ga ulang

> **Nega Volume kerak?**
> Telethon session faylida sizning Telegram profilingizga kirish uchun kerakli
> autentifikatsiya ma'lumotlari saqlanadi. Har safar login qilmaslik uchun
> bu fayl doimiy saqlanishi shart.

---

## 4. Telegram profilingizni login qilish

**Worker birinchi marta ishga tushganda session fayli yo'qligi sababli
xatolik bilan to'xtaydi.** Uni ishga tushirish uchun Telegram login kerak:

### 4.1. Worker service ni deploy qiling

Railway'da dastlabki deploy ni bajaring. Worker `railway.json` dagi
`startCommand` bo'yicha ishga tushadi va session yo'qligi haqida xabar chiqarib to'xtaydi.

### 4.2. Railway Shell orqali login

1. Railway dashboard → **Worker service** → **Shell** tugmasi
2. Container'ga terminal orqali kirasiz
3. Quyidagi buyruqni bajaring:

```bash
python backend/scripts/telegram_login.py
```

4. Telefon raqamingizni kiriting (`+998901234567` formatida)
5. Telegram'dan kelgan kodni kiriting
6. Agar 2FA yoqilgan bo'lsa, parolni ham kiriting

**Natija:**
```
Telegram profile session saved.
User ID: 123456789
Username: @your_username
Session path: /app/data/.sessions/telegram_user
```

> Session fayl `TELEGRAM_USER_SESSION_PATH` da ko'rsatilgan joyga saqlanadi.
> Agar siz uni `/app/data/.sessions/telegram_user` qilib sozlagan bo'lsangiz,
> fayl Volume'ga saqlanadi va keyingi deploy'larda o'chmaydi.

### 4.3. Worker ni qayta ishga tushiring

Railway dashboard → Worker service → **Redeploy**

Worker endi session faylini topadi va ishga tushadi. Log'larda quyidagini
ko'rishingiz kerak:

```
Telegram profile worker is running.
Incoming private messages will be stored in CRM.
Private auto-reply is enabled.
Group messages matching keywords will become leads.
```

---

## 5. Worker ishlayotganini tekshirish

### 5.1. Railway Log'lar

Railway dashboard → **Deployments** → **View Logs**

Ishlayotgan worker log'larida quyidagilar chiqadi:
- Yangi private xabar kelganda: `Message stored: Ali`
- Lead topilganda: `Lead created: sayt kerak from Uzbek Developers`
- Auto-reply yuborilganda: `Auto-replied to Ali`
- Outgoing xabar yuborilganda: `Queued reply sent to @ali`

### 5.2. Vercel API orqali tekshirish

Vercel'dagi CRM ga kirib, `/api/telegram/status` endpointini tekshiring:

```json
{
  "bot_token_configured": true,
  "webhook_secret_configured": true,
  "owner_user_id_configured": true,
  "profile_mode_enabled": true,
  "profile_api_configured": true,
  "profile_session_authorized": true
}
```

Barcha `true` bo'lishi kerak.

### 5.3. Lead kelayotganini tekshirish

CRM dashboard → **Asosiy panel** → yangi leadlar chiqyaptimi?

Yoki Vercel API orqali:
```bash
curl -H "Authorization: Bearer TOKEN" https://your-domain.vercel.app/api/leads
```

---

## 6. Avtomatik xabar (outreach) sozlash

Worker ishlayotgan bo'lsa, guruhdan lead topilganda avtomatik ravishda
mijoz profiliga xabar yuborishi mumkin. Buning uchun:

1. CRM → **Admin** panel → **Profilga yoziladigan xabarlar**
2. **"Keyword mos kelsa mijoz profiliga birinchi xabar yuborish"** toggle ni yoqing
3. Xabar template'ini sozlang (default template yetarli)
4. **Save** tugmasini bosing

Bu outreach xabarlar `OutgoingProfileMessage` jadvaliga "pending" status bilan
qo'shiladi va `send_pending_messages()` funksiyasi orqali worker ularni
har sekundda tekshirib, yuborib turadi.

---

## 7. Worker log'larini kuzatish

Railway dashboard → **Monitoring** → **Logs**

Muhim log liniyalari:

| Log | Ma'nosi |
|-----|---------|
| `Message stored: Ali` | Xabar CRM ga saqlandi |
| `Lead created: sayt kerak from Uzbek Developers` | Guruhdan yangi lead topildi |
| `Auto-replied to Ali` | Private xabarga avtomatik javob berildi |
| `Queued reply sent to @ali` | Outreach xabar yuborildi |
| `Message storage failed for ...` | Xabarni saqlashda xatolik |
| `Auto-reply failed for ...` | Javob berishda xatolik |
| `Queued reply failed for ...` | Outreach yuborishda xatolik |

---

## 8. Worker'ni qayta ishga tushirish

### 8.1. Redeploy
Railway dashboard → **Deployments** → **Redeploy**

### 8.2. Kod o'zgarishlaridan so'ng
GitHub'ga push qilganingizda Railway avtomatik redeploy qiladi
(agar Auto Deploy yoqilgan bo'lsa).

### 8.3. Volume muammosi
Agar "Session file not found" xatosi chiqsa:
1. **Shell** oching
2. `ls -la /app/data/.sessions/` ni tekshiring
3. Session fayli yo'q bo'lsa, `python backend/scripts/telegram_login.py` ni qayta bajaring
4. Agar Volume umuman mount bo'lmasa, Railway dashboard → Storage ni tekshiring

---

## 9. Muammo topish (Troubleshooting)

### Worker ishga tushmayapti
1. Log'larni tekshiring: Railway → Deployments → View Logs
2. Barcha environment variable'lar to'g'ri kiritilganligini tekshiring
3. `TELEGRAM_API_ID` va `TELEGRAM_API_HASH` my.telegram.org dan olinganligiga ishonch hosil qiling

### Session fayli topilmadi
1. Volume ulanganligini tekshiring
2. `python backend/scripts/telegram_login.py` ni Shell orqali bajaring
3. Telefon raqam va kodni to'g'ri kiritganingizni tekshiring

### Data base connection error
1. `DATABASE_URL` to'g'ri ekanligini tekshiring
2. Neon'dan connection string olinganligiga ishonch hosil qiling
3. Neon dashboard'da IP whitelist yoqilgan bo'lsa, Railway IP larini qo'shing

### Auto-reply ishlamayapti
1. `TELEGRAM_PROFILE_AUTO_REPLY_ENABLED=true` ekanligini tekshiring
2. Log'larda `"Private auto-reply is enabled."` chiqyaptimi?
3. Worker log'larida xatolik bormi?

### Outreach xabar ketmayapti
1. CRM → Admin panel → Outreach settings → **enabled** ekanligini tekshiring
2. Lead'da `sender_username` borligiga ishonch hosil qiling
3. Log'larda `Queued reply failed` xatosi chiqyaptimi?

---

## 10. Xavfsizlik

1. **Telegram API credentials** — hech qachon GitHub'ga commit qilmang
2. **Session fayl** — `.sessions/` papkasi `.gitignore` da bor, lekin Railway Volume'da saqlanadi
3. **Volume** — faqat sizning Railway account'ingizga tegishli
4. **Environment variables** — Railway'da encrypted holda saqlanadi
5. **Database** — Vercel va Railway bir xil Neon database'dan foydalanadi

---

## 11. Ma'lumotnoma

| Resurs | Havola |
|--------|--------|
| Railway docs | https://docs.railway.com |
| Railway Volumes | https://docs.railway.com/guides/volumes |
| Railway Config as Code | https://docs.railway.com/config-as-code/reference |
| Telegram API credentials | https://my.telegram.org/apps |
| Neon (PostgreSQL) | https://neon.tech |
| Loyiha GitHub | https://github.com/your-repo/yourlance |
