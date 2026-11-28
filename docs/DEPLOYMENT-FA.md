# استقرار GoldPulse از صفر (فارسی)

> این راهنما طوری نوشته شده که کسی که هرگز Cloudflare کار نکرده هم بتواند در ~۲۰ دقیقه پروژه را بالا بیاورد.
> دو قدم آخر به «مالک حساب» نیاز دارد؛ بقیه را می‌توان با ترمینال انجام داد.

## ۰) پیش‌نیازها

- Node.js 18+ (ترجیحاً 20) — `node -v`
- یک اکانت رایگان [Cloudflare](https://dash.cloudflare.com) و یک اکانت GitHub
- این repository (clone یا fork)

## ۱) نصب محلی و تست

```bash
git clone https://github.com/NarimanKhaleghi/goldpulse.git
cd goldpulse
npm install                      # typescript + vitest
npm test                         # 65 تست محاسبات/parserها باید پاس شود

npm --prefix frontend install
npm --prefix frontend run typecheck
npm --prefix frontend run build  # خروجی: frontend/dist

npm --prefix worker install
npm --prefix worker run typecheck
```

اجرای محلی Worker (با شبیه‌ساز Durable Object، بدون لاگین):

```bash
cd worker
npx wrangler dev --test-scheduled
# در ترمینال دوم:
curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"   # اجرای دستی چرخه جمع‌آوری
curl http://localhost:8787/api/snapshot                   # سند قیمت‌ها
```

## ۲) استقرار Worker روی Cloudflare (قدم مالک حساب)

```bash
cd worker
npx wrangler login          # مرورگر باز می‌شود؛ Allow بزنید
npx wrangler deploy         # Worker + Cron + Durable Object ساخته می‌شود
```

خروجی چیزی شبیه `https://goldpulse-worker.<subdomain>.workers.dev` است — **این URL را نگه دارید.**

### تنظیمات پیشنهادی بلافاصله بعد از deploy

```bash
# توکن ادمین (اختیاری ولی توصیه‌شده؛ بدون آن endpointهای ادمین ۴۰۳ می‌دهند)
npx wrangler secret put ADMIN_TOKEN     # یک رشته تصادفی طولانی وارد کنید

# محدودکردن CORS به دامنه Pages خودتان
# در worker/wrangler.toml مقدار ALLOWED_ORIGINS را به شکل زیر بگذارید و دوباره deploy کنید:
# ALLOWED_ORIGINS = "https://NarimanKhaleghi.github.io,http://localhost:5173"
```

بررسی صحت: `curl https://goldpulse-worker.<subdomain>.workers.dev/api/health` → `{"ok":true,...}`
بعد از یک دقیقه: `/api/snapshot` باید پر باشد (Cron هر دقیقه خودش اجرا می‌شود).
برای دیدن وضعیت Cron: داشبورد Cloudflare → Workers → goldpulse-worker → Triggers.

## ۳) استقرار Frontend روی GitHub Pages (قدم مالک حساب)

1. در GitHub وارد `Settings → Pages` شوید.
2. در **Source** گزینه **GitHub Actions** را انتخاب کنید (نه deploy from branch).
3. همینقدر! فایل `.github/workflows/pages.yml` با هر push به `main`، فرانت را build و منتشر می‌کند.
   URL معمول: `https://<username>.github.io/goldpulse/`

### اتصال فرانت به Worker

فایل `frontend/public/app-config.json` را ویرایش کنید:

```json
{ "apiBaseUrl": "https://goldpulse-worker.<subdomain>.workers.dev" }
```

commit + push → Pages دوباره deploy می‌کند. (بدون این مرحله، داشبورد پیام «اتصال به API برقرار نشد» می‌دهد.)

## ۴) CI

`.github/workflows/ci.yml` روی هر push تست‌ها، typecheck و build را اجرا می‌کند — نیازی به تنظیم ندارد.

## ۵) دامنه سفارشی (اختیاری)

- Pages: `Settings → Pages → Custom domain`
- Worker: در داشبورد Cloudflare → Workers → goldpulse-worker → Settings → Domains & Routes

## ۶) PWA

چیزی برای فعال‌سازی نیست: `manifest.webmanifest` و Service Worker به‌صورت خودکار build می‌شوند.
در Chrome: منو → «Install app» (یا دکمه «نصب» داخل داشبورد).
در iOS Safari: Share → Add to Home Screen (راهنمای تصویری داخل خود برنامه نمایش داده می‌شود).

## ۷) تغییر مقادیر زمان‌بندی

`worker/wrangler.toml`:
- `crons = ["* * * * *"]` — استعلام هر دقیقه (حداقل پلن رایگان)
- `UPDATE_INTERVAL_SEC = "60"` — بازه استعلام
- `FRESHNESS_SEC = "180"` — پنجره تازگی قیمت برای ورود به میانگین

بعد از تغییر: `npx wrangler deploy`.

## خلاصه ترتیب قدم‌ها

```
clone → npm test → wrangler login → wrangler deploy → (secret + CORS) →
GitHub Settings → Pages → Source: GitHub Actions →
app-config.json ← URL Worker → push → داشبورد آماده است
```
