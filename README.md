# 🚀 Yourlance — Telegram-first Freelancer CRM

Freelancer va kichik biznes uchun Telegram asosidagi CRM tizimi. Leadlarni avtomatik yig'ish, loyihalarni boshqarish, moliyaviy tahlil va mijozlar bilan ishlash uchun to'liq platforma.

---

## 📋 Mundarija

- [Arxitektura](#-arxitektura)
- [Funksiyalar](#-funksiyalar)
- [Ishga tushirish](#-ishga-tushirish)
- [Admin panel](#-admin-panel)
- [Telegram bot sozlamalari](#-telegram-bot-sozlamalari)
- [CRM panel](#-crm-panel)
- [Environment variables](#-environment-variables)
- [Deployment](#-deployment)
- [Loyiha tuzilishi](#-loyiha-tuzilishi)
- [License](#-license)

---

## 🏗 Arxitektura

Loyiha **2 ta alohida backend** va **2 ta frontend** serverda ishlaydi:

| Komponent | Port | Texnologiya | Tavsif |
|-----------|------|-------------|--------|
| **CRM Backend** | `8001` | FastAPI + SQLAlchemy | CRM API (leadlar, loyihalar, kalendar, moliya) |
| **Admin Backend** | `8002` | FastAPI + SQLAlchemy | Admin API (foydalanuvchilar, tariflar, bot) |
| **CRM Frontend** | `5173` | React + Vite + TypeScript | Freelancer CRM paneli |
| **Admin Frontend** | `5174` | React + Vite + TypeScript | Admin boshqaruv paneli |

```
┌──────────┐     ┌──────────┐     ┌────────────┐
│ 5173     │────▶│ 8001     │────▶│ PostgreSQL │
│ CRM UI   │     │ CRM API  │     │            │
└──────────┘     └──────────┘     │ SQLite     │
                                  │ (local)    │
┌──────────┐     ┌──────────┐     └────────────┘
│ 5174     │────▶│ 8002     │
│ Admin UI │     │ Admin API│
└──────────┘     └──────────┘
```

---

## ✨ Funksiyalar

### 🤖 Telegram Bot

| Funksiya | Tavsif |
|----------|--------|
| Bot API webhook | Guruh va kanallardan xabarlarni real-time qabul qilish |
| Bot sozlamalari | Admin panel orqali token, username, start xabarini o'zgartirish |
| Bot komandalari | `/start` xabarini va komandalarni admin paneldan sozlash |
| Avtomatik reply | Profil orqali avtomatik javob yozish |

### 📥 Lead avtomatlashtirish

| Funksiya | Tavsif |
|----------|--------|
| Kalit so'zlar | Guruh/kanaldagi xabarlarni kalit so'zlar bo'yicha filtr qilish |
| Lead scoring | Leadlarni status bo'yicha baholash (new → contacted → qualified → won/lost) |
| Ad filter | Reklama xabarlarni avtomatik filtrlash |
| Lead eslatmalar | Leadga follow-up reminder qo'yish |
| Source tracking | Lead qaysi guruh/kanaldan kelganini kuzatish |

### 📊 CRM Paneli

| Funksiya | Tavsif |
|----------|--------|
| **Dashboard** | Leadlar, loyihalar, moliya ko'rsatkichlari umumiy ko'rinish |
| **Lead Inbox** | Barcha kelgan leadlar, filtr, tartiblash, tahrirlash |
| **Project Board** | Kanban doska (drag & drop), vaqt kuzatish, mijoz aloqa tarixi |
| **Analytics** | Lead, loyiha va mijoz tahlili |
| **Finance** | Daromad, xarajat, maqsadlar, to'lov tahlili |
| **Calendar** | Oy/hafta ko'rinishi, takrorlanuvchi vazifalar (repeat tasks) |
| **Portfolio** | Bajarilgan loyihalar portfoliyosi |

### 📅 Kalendar (yangi!)

| Funksiya | Tavsif |
|----------|--------|
| **Oy ko'rinishi** | Standart oy kalendri, badge'lar bilan |
| **Hafta ko'rinishi** | 7 kunlik soat qatorlari bilan (06:00-23:00) |
| **Takrorlanuvchi vazifalar** | Daily, weekday, weekly, monthly, yearly |
| **Haftalik day picker** | Du-Se-Ch-Pa-Ju-Sh-Yak tugmalari |
| **Side panel** | Vazifalarni ko'rish, qo'shish, o'chirish, bajarilgan deb belgilash |

### 👤 Profil va Ulanish

| Funksiya | Tavsif |
|----------|--------|
| **Telegram profil ulash** | API ID + API Hash + telefon orqali |
| **2FA support** | Ikki bosqichli parolni avtomatik so'rash |
| **SMS resend** | Kodni qayta yuborish tugmasi + 60 soniya taymer |
| **Connection history** | Ulanish holati timeline, oxirgi xatolik logi |
| **Account details** | Telefon, Telegram ID, oxirgi faollik, kuzatilgan guruhlar |
| **Parolni o'zgartirish** | CRM panel orqali |
| **Ma'lumotlarim** | Username, email, to'liq ism ko'rish |

### 🔧 Admin Panel

| Funksiya | Tavsif |
|----------|--------|
| **Dashboard** | CRM statistikasi, bot monitoring widget'lar |
| **Foydalanuvchilar** | CRM userlarni ko'rish, bloklash, Telegram ulanishini boshqarish |
| **Bot monitoring** | Suhbatlar tahlili, sentiment, keyword, kategoriya breakdown |
| **Bot sozlamalari** | Token, username, start xabar, komandalar |
| **Telegram sozlamalari** | Bot token, webhook, owner ID |
| **Tarif rejalari** | Tariflarni CRUD boshqarish (narx, imkoniyatlar) |
| **Admin tayinlash** | Yangi admin qo'shish, bloklash |
| **Audit log** | Admin harakatlari tarixi |
| **Support chat** | CRM userlar bilan admin panel orqali chat |

### 🔐 Xavfsizlik

| Funksiya | Tavsif |
|----------|--------|
| JWT authentication | Admin va CRM userlar uchun alohida token |
| Telegram webhook secret | Bot webhook xavfsizligi |
| Ikki bosqichli auth | Telegram 2FA support |
| Audit log | Barcha admin harakatlari kuzatiladi |
| CORS | Sozlanadigan CORS origins |

---

## 📸 Screenshots

> Skrinshotlar loyihani lokalda ishga tushirib, o'z brauzeringizda ko'rish orqali yangilanadi.
> Quyidagi skrinshotlar **Admin panel** dan olingan (http://127.0.0.1:5174).

### Admin Panel

| Dashboard | Foydalanuvchilar |
|-----------|-----------------|
| <img src="screenshots/admin-dashboard.png" alt="Admin Dashboard" width="400"/> | <img src="screenshots/admin-users.png" alt="Admin Users" width="400"/> |

| Bot monitoring | Sozlamalar |
|---------------|------------|
| <img src="screenshots/admin-bot-monitoring.png" alt="Bot Monitoring" width="400"/> | <img src="screenshots/admin-settings.png" alt="Admin Settings" width="400"/> |

| Telegram ulanishlar |
|--------------------|
| <img src="screenshots/admin-telegram-connections.png" alt="Telegram Connections" width="400"/> |

### CRM Panel

> 🚧 CRM panel skrinshotlari backend ro'yxatdan o'tish tizimi to'liq ishga tushgandan so'ng qo'shiladi.

| Panel | Tavsif | Sahifa |
|-------|--------|--------|
| 🏠 **Dashboard** | Leadlar, loyihalar va moliya ko'rsatkichlari | `http://127.0.0.1:5173/` → Asosiy |
| 📥 **Lead Inbox** | Barcha kelgan leadlar, filtr va status boshqaruvi | `http://127.0.0.1:5173/` → Leadlar |
| 📋 **Project Board** | Kanban doska, vaqt kuzatish, mijoz aloqa tarixi | `http://127.0.0.1:5173/` → Ishlar |
| 📊 **Analytics** | Lead, loyiha va mijoz tahlili | `http://127.0.0.1:5173/` → Analitika |
| 💰 **Finance** | Daromad, maqsadlar, to'lov tahlili | `http://127.0.0.1:5173/` → Moliya |
| 📅 **Calendar** | Oy/hafta ko'rinishi, takrorlanuvchi vazifalar | `http://127.0.0.1:5173/` → Kalendar |
| 👤 **Profil** | Telegram ulash, parol o'zgartirish, akkaunt ma'lumotlari | `http://127.0.0.1:5173/` → Profil |
| 💬 **Support** | Admin panelga murojaat qilish | `http://127.0.0.1:5173/` → Support |
| 📁 **Portfolio** | Bajarilgan loyihalar portfoliyosi | `http://127.0.0.1:5173/` → Portfolio |

> 💡 **Kirish:**
> - **CRM panel:** http://127.0.0.1:5173/ → Ro'yxatdan o'tish orqali
> - **Admin panel:** http://127.0.0.1:5174/ → `admin` / `admin123`
> - **Bot:** Telegram orqali botga /start yuborib, profilingizni CRM ga ulang

---

## 🚀 Ishga tushirish

### 1. Avtomatik (tavsiya qilinadi)

```bash
./run-local.sh
```

Script avtomatik:
1. Python virtual environment yaratadi (`.venv`)
2. Backend dependency'larni o'rnatadi
3. Frontend dependency'larni o'rnatadi (`npm ci`)
4. Agar `backend/.env` bo'lmasa, avtomatik generatsiya qiladi
5. Barcha 4 serverni ishga tushiradi:
   - CRM Backend → `http://127.0.0.1:8001`
   - Admin Backend → `http://127.0.0.1:8002`
   - CRM Frontend → `http://127.0.0.1:5173`
   - Admin Frontend → `http://127.0.0.1:5174`
6. Serverlar tayyor bo'lguncha kutadi (max 30 soniya)

### 2. Qo'lda ishga tushirish

**Backend (2 ta terminal):**

```bash
# 1-terminal: CRM Backend (port 8001)
cd backend
source ../.venv/bin/activate
uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload

# 2-terminal: Admin Backend (port 8002)
cd backend
source ../.venv/bin/activate
uvicorn app.admin_main:app --host 127.0.0.1 --port 8002 --reload
```

**Frontend (2 ta terminal):**

```bash
# 3-terminal: CRM Frontend (port 5173)
cd frontend
VITE_API_BASE_URL=http://127.0.0.1:8001 VITE_DEFAULT_MODE=crm npm run dev

# 4-terminal: Admin Frontend (port 5174)
cd frontend
VITE_API_BASE_URL=http://127.0.0.1:8002 VITE_DEFAULT_MODE=admin npm run dev
```

### 3. Kirish ma'lumotlari

Agar `backend/.env` yangi yaratilgan bo'lsa, script quyidagilarni generatsiya qiladi:

| Panel | Username | Parol | URL |
|-------|----------|-------|-----|
| **CRM** | Ro'yxatdan o'tish orqali | — | http://127.0.0.1:5173 |
| **Admin** | `admin` | `admin123` | http://127.0.0.1:5174 |

> ⚠️ **Muhim:** Production'da SECURE_KEY, ADMIN_EMAIL va ADMIN_PASSWORD ni o'zgartiring!

---

## 🔧 Admin panel

Admin panel `http://127.0.0.1:5174` da ishlaydi.

### Bot tokenni ulash

1. Admin panel → **Sozlamalar** → **Telegram** tab
2. Bot token, webhook secret, owner user ID kiriting
3. **Test** tugmasi orqali ulanishni tekshiring

### Bot sozlamalarini o'zgartirish

1. Admin panel → **Sozlamalar** → **Botni sozlash** tab
2. Bot nomi, tavsifi, start xabari, komandalarni kiriting
3. Telegram API ga avtomatik yuboriladi

### Foydalanuvchilarni boshqarish

1. Admin panel → **Foydalanuvchilar**
2. Foydalanuvchilarni bloklash/faollashtirish
3. Telegram profil ulanishini uzish yoki bloklash

---

## 🤖 Telegram bot sozlamalari

### Bot token (admin panel orqali)

1. `@BotFather` dan bot yarating va tokenni oling
2. Admin panel → Sozlamalar → Telegram → Bot token maydoniga joylang
3. "Saqlash" tugmasini bosing
4. Bot avtomatik ishga tushadi

### Profil ulash (har bir user)

Har bir CRM foydalanuvchisi o'z Telegram profilini ulashi mumkin:

1. CRM panel → Profil → Telegram profil
2. API ID va API Hash kiriting ([my.telegram.org](https://my.telegram.org) dan oling)
3. Telefon raqam kiriting
4. SMS kodni tasdiqlang (60 soniya taymer)
5. Agar 2FA yoqilgan bo'lsa, parolni kiriting

### Bot monitoring

Admin panel → **Bot monitoring** da:
- Suhbatlar overview (jami, bugun, o'rtacha)
- Sentiment tahlili (positive/negative/neutral)
- Bot diqqat markazi (top keywordlar)
- Suhbat sifati (completion rate, lead generation)
- Kategoriya breakdown (work/personal/service)

---

## 📁 Loyiha tuzilishi

```
yourlance/
├── README.md                    # 📘 Siz turgan joy
├── run-local.sh                 # 🚀 Avtomatik ishga tushirish skripti
├── requirements.txt             # Root dependency'lar
├── package.json                 # Root package.json
│
├── backend/                     # 🐍 Python FastAPI backend
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py              # CRM FastAPI app (port 8001)
│   │   ├── admin_main.py        # Admin FastAPI app (port 8002)
│   │   ├── core/                # Config, security, DB base
│   │   ├── db/                  # Database session, base models
│   │   ├── shared/              # Shared models (User)
│   │   ├── admin/               # Admin panel routes, models
│   │   ├── crm/                 # CRM routes, models (leads, projects, finance, calendar)
│   │   ├── bot/                 # Bot routes, models, integrations, services
│   │   ├── api/                 # Auth routes (user + admin + demo)
│   │   └── schemas/             # Shared schemas
│   ├── scripts/                 # Worker scripts
│   └── docs/                    # 📚 Documentation
│
├── frontend/                    # ⚛️ React + Vite + TypeScript
│   ├── package.json
│   ├── vite.config.ts
│   ├── src/
│   │   ├── main.tsx             # Entry point
│   │   ├── pages/App.tsx        # Main App component (routing, auth, layout)
│   │   ├── components/          # UI components
│   │   │   ├── CalendarView.tsx         # 📅 Kalendar (oy/hafta, repeat)
│   │   │   ├── LeadInbox.tsx            # 📥 Leadlar
│   │   │   ├── ProjectBoard.tsx         # 📋 Kanban board
│   │   │   ├── FinancePanel.tsx         # 💰 Moliya
│   │   │   ├── DashboardHome.tsx        # 📊 Dashboard
│   │   │   ├── AdminDashboard.tsx       # 📈 Admin dashboard
│   │   │   ├── AdminUsers.tsx           # 👥 Foydalanuvchilar
│   │   │   ├── AdminPanel.tsx           # ⚙️ Admin sozlamalar
│   │   │   ├── AdminBotLog.tsx          # 🤖 Bot monitoring
│   │   │   ├── ProfilePanel.tsx         # 👤 Profil panel
│   │   │   ├── TelegramConnectModal.tsx # 📱 Telegram ulash
│   │   │   ├── CalendarView.tsx         # 📅 Kalendar
│   │   │   └── ...                      # Boshqa komponentlar
│   │   └── lib/
│   │       ├── api.ts           # 🌐 API client (barcha endpointlar)
│   │       └── types.ts         # 📝 TypeScript types
│   └── index.html
│
├── api/                         # Vercel serverless entry
├── tests/                       # Python testlar
└── docs/                        # Qo'shimcha dokumentatsiya
```

---

## 🌍 Environment variables

| Variable | Default | Tavsif |
|----------|---------|--------|
| `DATABASE_URL` | `sqlite:///./crm.db` | Ma'lumotlar bazasi |
| `SECRET_KEY` | *(random)* | JWT signing key |
| `ADMIN_EMAIL` | `admin@local.dev` | Super admin email |
| `ADMIN_USERNAME` | `admin` | Super admin username |
| `ADMIN_PASSWORD` | *(random)* | Super admin parol |
| `TELEGRAM_BOT_TOKEN` | `""` | Bot token (admin panel orqali) |
| `TELEGRAM_WEBHOOK_SECRET` | *(random)* | Webhook secret |
| `TELEGRAM_OWNER_USER_ID` | `""` | Bot owner Telegram ID |
| `CORS_ORIGINS` | `*` | CORS allow origins |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8001` | CRM API URL |
| `VITE_ADMIN_API_BASE_URL` | `http://127.0.0.1:8002` | Admin API URL |
| `VITE_DEFAULT_MODE` | `crm` | Default mode (crm/admin) |

---

## 🚢 Deployment

### Vercel

```bash
vercel --prod
```

Kerakli environment variables:
- `DATABASE_URL` — PostgreSQL URL
- `SECRET_KEY` — Yagona maxfiy kalit
- `ADMIN_EMAIL` — Admin email
- `ADMIN_PASSWORD` — Admin parol
- `TELEGRAM_BOT_TOKEN` — Bot token
- `TELEGRAM_WEBHOOK_SECRET` — Webhook secret

Batafsil: [docs/VERCEL_DEPLOY.md](docs/VERCEL_DEPLOY.md)

### Railway (worker)

```bash
railway up
```

Batafsil: [docs/RAILWAY_WORKER_DEPLOY.md](docs/RAILWAY_WORKER_DEPLOY.md)

---

## 🧪 Testlar

```bash
# Backend testlari
cd backend
source ../.venv/bin/activate
pip install -r ../requirements-dev.txt
pytest

# Frontend type check
cd frontend
npx tsc --noEmit
```

---

## 📚 Qo'shimcha dokumentatsiya

| Fayl | Tavsif |
|------|--------|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arxitektura detallari |
| [docs/TELEGRAM_SETUP.md](docs/TELEGRAM_SETUP.md) | Telegram sozlash |
| [docs/TELEGRAM_PROFILE_MODE.md](docs/TELEGRAM_PROFILE_MODE.md) | Profil rejimi |
| [docs/PROFILE_LINKING.md](docs/PROFILE_LINKING.md) | Profil ulash |
| [docs/VERCEL_DEPLOY.md](docs/VERCEL_DEPLOY.md) | Vercel deploy |
| [docs/RAILWAY_WORKER_DEPLOY.md](docs/RAILWAY_WORKER_DEPLOY.md) | Railway worker |
| [docs/SECURITY.md](docs/SECURITY.md) | Xavfsizlik |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Rivojlanish rejasi |

---

## 📄 License

MIT
