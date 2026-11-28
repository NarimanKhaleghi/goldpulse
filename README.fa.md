<div dir="rtl">

# GoldPulse — مانیتورینگ لحظه‌ای بازار آنلاین طلای ایران

**قیمت فروش لحظه‌ای پلتفرم‌های طلای آنلاین ایران، انس جهانی (XAUT/USDT از چند صرافی)، قیمت تتر در برابر ریال و قیمت نظری جهانی طلای ۱۸ عیار** — همه استانداردشده به «ریال بر گرم» و منتشرشده در یک Snapshot واحد و کش‌شده.

**فرانت:** GitHub Pages (PWA استاتیک) · **خط داده:** Cloudflare Workers روی پلن رایگان با Cron هر دقیقه، ذخیره در Durable Object و کش لبه.
**صفر scraping به ازای کاربر:** تعداد کاربران هیچ اثری روی تعداد درخواست به سایت‌های مرجع ندارد — ۱۰۰۰ کاربر دقیقاً مثل ۱ کاربر است.

> English README: [README.md](README.md) · راهنمای استقرار: [docs/DEPLOYMENT-FA.md](docs/DEPLOYMENT-FA.md)

## امکانات داشبورد

- **۶ تب:** طلای ۱۸ عیار · طلای ۲۴ عیار (طلا دیجیتال) · مقایسه یکپارچه بازار · انس جهانی · تتر · وضعیت سیستم
- **کارت‌های بالای صفحه:** میانگین انس جهانی، میانگین طلای ۱۸ عیار بازار ایران، **قیمت نظری جهانی ۱۸ عیار** + نشان اختلاف (حباب/تخفیف داخلی)
- **محاسبات دقیق:** اعشار ثابت مبتنی بر BigInt (دقت ۸ رقم، گرد کردن banker) — تومان↔ریال ×۱۰، میلی‌گرم→گرم ×۱۰۰۰، مثقال ۴٫۶۰۸۳ گرم، اونس تروا ۳۱٫۱۰۳۴۷۶۸ گرم، تبدیل ۱۸↔۲۴ عیار — همه با تست مقایسه‌ای مقابل Python Decimal مستقل
- **میانگین‌گیری هوشمند:** پنجره تازگی، بازه منطقی، **شناسایی داده پرت با MAD همراه با انتشار دلیل حذف** (در تست زنده همان خطای واقعی ×۱۰ واحد را پیدا کرد)، میانه، هشدار نمونه کم
- **پایداری:** timeout و سقف حجم برای هر منبع، Retry با Exponential Backoff + Jitter، Circuit Breaker با probe نیمه‌باز، سقف subrequest در هر چرخه، قفل جلوگیری از هم‌پوشانی Cron
- **رابط کاربری حرفه‌ای RTL:** فونت وزیرمتن (خودمیزبان)، تم تاریک/روشن، ارقام فارسی/انگلیسی، جدول‌های مرتب‌شونده که در موبایل به کارت تبدیل می‌شوند، تایمر معکوس با تصحیح اختلاف ساعت (هرگز منفی نمی‌شود)، بنر آفلاین با اعلام صادقانه عمر داده
- **PWA واقعی:** نصب‌پذیر (پرامپت Chrome + راهنمای تصویری iOS)، اجرای آفلاین، آدرس API از فایل `app-config.json` بدون rebuild
- **شفافیت کامل:** تب وضعیت سیستم نشان می‌دهد هر منبع در چه وضعیتی است، تأخیر و آخرین خطای آن، لیست حذف‌شده‌ها با دلیل و شمارنده مصرف روزانه

## معماری (پلن رایگان، هزینه صفر)

```
Cron هر دقیقه  ──►  Cloudflare Worker (scheduled)
                     زمان‌بندی منابع سرِرسید → fetch (retry/backoff/breaker، ≤۳۸ subrequest، هم‌زمانی ۵)
                     → نرمال‌سازی + اعتبارسنجی → Snapshot (Durable Object با SQLite)
مرورگر کاربر ────►  GitHub Pages ──► GET /api/snapshot ──► کش لبه (۱۰ ثانیه، SWR ۵۰) ──► در صورت miss فقط یک بار از DO
```

دلیل انتخاب معماری و گزینه‌های ردشده (کامیت دقیقه‌ای گیت‌هاب، KV خالص) در [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) و محاسبه کامل سهمیه پلن رایگان در [COST-ANALYSIS.md](COST-ANALYSIS.md).

## استقرار زنده

- **داشبورد:** https://narimankhaleghi.github.io/goldpulse/
- **API:** https://goldpulse.thepm.ir (`/api/health` و `/api/snapshot`)

Worker روی دامنه‌ی اختصاصی `goldpulse.thepm.ir` سرو می‌شود؛ `*.workers.dev` استفاده نمی‌شود.

## شروع سریع

```bash
npm install && npm test                     # ۶۵ تست، همه سبز
cd worker && npx wrangler login && npx wrangler deploy
# → هاست workers.dev را چاپ می‌کند؛ برای آدرس پایدار یک دامنه اختصاصی وصل کنید
```

GitHub Pages: مخزن فعلاً از منبع قدیمی **Deploy from a branch** (شاخه `main` / ریشه) استفاده می‌کند.
اسکریپت `scripts/publish-pages.sh` فرانت‌اند را build می‌کند و `frontend/dist` را در ریشه‌ی مخزن
می‌گذارد؛ همان چیزی که Pages سرو می‌کند. اگر `Settings → Pages → Source` را به **GitHub Actions**
تغییر دهید، workflow موجود `pages.yml` کار را می‌گیرد و اسکریپت اختیاری می‌شود.
آدرس Worker را در `frontend/public/app-config.json` بگذارید.

راهنمای کامل صفر تا صد: [docs/DEPLOYMENT-FA.md](docs/DEPLOYMENT-FA.md) · مرجع API: [docs/API.md](docs/API.md) · افزودن منبع: [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md)

## منابع داده (تأییدشده در ۱۴۰۵/۰۹/۰۷ = 2026-11-28)

| گروه | منابع |
|---|---|
| انس جهانی XAUT/USDT | Bybit · OKX · Gate.io · Bitget · KuCoin · Wallex (+ Binance PAXG و Bitfinex XAUT/USD به‌عنوان مرجع) |
| طلای دیجیتال ۲۴ عیار ایران | TGJU گرم۲۴ · طلاین ۲۴ع (قیمت مرجع؛ هیچ پلتفرم ۲۴ عیار از Cloudflare در دسترس نیست) |
| پلتفرم‌های طلا (۱۸ عیار) | همراه گلد (قیمت فروش) · ازکی سرمایه · گرمی |
| مراجع بازار ایران | TGJU (گرم۱۸/گرم۲۴ ریالی) · طلاین (۱۸ع/۲۴ع) |
| تتر/ریال | TGJU `crypto-tether-irr` (والکس از Cloudflare بلاک است) |

منابع ثبت‌شده ولی غیرفعال با دلیل مستند (بلاک ربات / عدم دسترسی): ملی گلد، دیجی‌کالا گلد، نوبیتکس، لقلقه‌من، بیت‌پین، رمزینکس، OK-EX، Exir، تب‌دیل، API ارزدیجیتال.
**هیچ داده‌ای ساختگی نیست** — منبع بلاک‌شده تا تأیید زنده غیرفعال می‌ماند. گزارش کامل تحقیق: [SOURCES.md](SOURCES.md).

## ساختار پروژه

```
frontend/   React 18 + Vite + TS + vite-plugin-pwa (RTL، تم تاریک/روشن، ۶ تب)
worker/     Cloudflare Worker: collectors، parsers، normalizers، calculations، storage، cron، api
shared/     انواع داده و ثابت‌ها (APP_NAME اینجاست — راهنمای تغییر نام در docs)
docs/       ARCHITECTURE · API · DATA-SOURCES · DEPLOYMENT (FA/EN) · TROUBLESHOOTING
SOURCES.md  رجیستری کامل تحقیق منابع · COST-ANALYSIS.md سهمیه رایگان · SECURITY.md امنیت
```

## تست‌ها

- `npm test` — ۶۵ تست Vitest: ریاضیات اعشار/واحد/عیار/اونس مقابل مرجع Python-Decimal، آمار (تازگی، MAD، میانگین/میانه)، هر Parser با **Fixture واقعی ضبط‌شده**، محدودیت‌های رجیستری (سقف subrequest و timeout و حجم) و قواعد ساخت Snapshot.
- تایپ‌سیف در کل پروژه (`tsc --noEmit`) و بیلد production فرانت‌اند تأییدشده.
- تست دود زنده: یک چرخه واقعی Cron با `wrangler dev` اسنپ‌شات پر از ۱۱ منبع از ۱۴ منبع تولید کرد و شکست‌ها با کد خطا گزارش شدند.

## سازنده

توسعه داده شده با ❤️ توسط **نریمان خالقی** — همین متن در فوتر داشبورد هم دیده می‌شود.

لایسنس: MIT — [LICENSE](LICENSE).

</div>
