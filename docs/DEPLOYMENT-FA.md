# راهنمای کامل استقرار GoldPulse — قدم به قدم (فارسی)

> وضعیت فعلی repo (بررسی‌شده در 2026-11-28): کد push شده و CI فعال است، ولی
> GitHub Pages هنوز در حالت «Jekyll از روی branch» است (صفحه‌ی فعلی فقط README را
> با پوسته‌ی Jekyll نشان می‌دهد، نه برنامه‌ی React) و Worker هنوز روی Cloudflare
> deploy نشده. با اجرای دقیق همین قدم‌ها، داشبورد زیر ~۱۵ دقیقه زنده می‌شود.
> در هر گام، «نتیجه‌ی مورد انتظار» نوشته شده — تا آن را ندیدید، به گام بعد نروید.

## نقشه راه در یک نگاه

```
گام ۰  رفع خطاهای npm محلی            (ترمینال شما)
گام ۱  اجرای تست‌ها و build            (ترمینال شما)
گام ۲  دیپلوی Worker در Cloudflare     (ترمینال شما + مرورگر برای login)
گام ۳  سوییچ GitHub Pages به Actions   (وب GitHub — قدم مالک حساب)
گام ۴  اتصال فرانت به Worker و push    (ترمینال شما)
گام ۵  قفل CORS + توکن ادمین           (ترمینال شما)
گام ۶  راستی‌آزمایی نهایی              (curl + مرورگر)
```

## گام ۰ — رفع سه خطای npm محلی

سه خطایی که در ترمینال دیدید — `Bus error`، `TS1010 در postcss.d.ts` و
`The package "@cloudflare/workerd-linux-64" could not be found` — هیچ‌کدام باگ کد
نیستند؛ هر سه مربوط به وضعیت `node_modules` و تنظیمات npm روی سیستم شماست
(توضیح کامل علت هر کدام: docs/TROUBLESHOOTING.md). درمان یک‌جا:

```bash
# ۱) اگر npm شما optional ها را حذف می‌کند، برگردانید:
npm config get omit
# اگر در خروجی کلمه optional بود، اجرا کنید:
npm config delete omit

# ۲) npm های جدید (11.19+) اسکریپت‌های postinstall را تا وقتی تأیید نشوند اجرا نمی‌کنند:
npm install-scripts ls
npm install-scripts approve esbuild
npm install-scripts approve workerd

# ۳) پاکسازی کامل و نصب مجدد (node_modules فعلی شما خراب است):
cd ~/Downloads/goldpulse
rm -rf node_modules package-lock.json frontend/node_modules worker/node_modules
npm install --include=optional --no-audit --no-fund
npm --prefix frontend install --include=optional --no-audit --no-fund
npm --prefix worker install --include=optional --no-audit --no-fund
```

اگر بعد از این‌ها wrangler باز هم workerd را پیدا نکرد:

```bash
cd ~/Downloads/goldpulse/worker
npm install --include=optional --no-save @cloudflare/workerd-linux-64@1.20261127.1
```

## گام ۱ — تست و build محلی

```bash
cd ~/Downloads/goldpulse
git pull origin main                      # آخرین اصلاحات را بگیرید
npm test                                  # → 65/65 پاس
npm --prefix frontend run build           # → dist ساخته می‌شود، بدون TS1010
cd worker && npx wrangler --version       # → 4.169.0 (یا مشابه)
cd ..
```

هر سه فرمان باید بدون خطا تمام شوند؛ در غیر این صورت گام ۰ را کامل نکرده‌اید.

## گام ۲ — دیپلوی Worker در Cloudflare

```bash
cd ~/Downloads/goldpulse/worker
npx wrangler login
# مرورگر باز می‌شود → Login به اکانت Cloudflare → Allow بزنید → به ترمینال برگردید

npx wrangler deploy
```

در انتهای خروجی چیزی شبیه این می‌بینید:

```
Deployed goldpulse-worker triggers (1)
  cron: * * * * *
https://goldpulse-worker.<your-subdomain>.workers.dev
```

**این URL را کپی کنید** — گام ۴ لازمش دارد. با اولین deploy، خودِ Worker، Cron Trigger
هر دقیقه و namespace داوبل‌جکت (`SnapshotStore`) خودکار ساخته می‌شوند؛ نیازی به
ساخت دستی KV/Durable Object در داشبورد نیست.

بلافاصله صحت را چک کنید:

```bash
curl https://goldpulse-worker.<your-subdomain>.workers.dev/api/health
# → {"ok":true,"app":"GoldPulse","ts":"..."}
```

بعد از حداکثر ۱–۲ دقیقه (اولین اجرای Cron):

```bash
curl "https://goldpulse-worker.<your-subdomain>.workers.dev/api/snapshot" | head -c 400
# → سند snapshot با meta و ردیف منابع
# اگر 503 NO_SNAPSHOT_YET دیدید، یک دقیقه دیگر تکرار کنید
```

## گام ۳ — GitHub Pages را به حالت «GitHub Actions» ببرید

صفحه‌ی فعلی `https://narimankhaleghi.github.io/goldpulse/` محتوای README با پوسته‌ی
Jekyll است، نه برنامه — یعنی Pages هنوز روی **Deploy from a branch** است و workflow
نمی‌تواند منتشر کند. تغییرش دهید:

1. مرورگر: `https://github.com/NarimanKhaleghi/goldpulse/settings/pages`
2. بخش **Build and deployment → Source** را روی **GitHub Actions** بگذارید
   (نه Deploy from a branch).
3. workflow را اجرا کنید — یکی از دو راه:
   - از وب: `https://github.com/NarimanKhaleghi/goldpulse/actions` →
     «Deploy frontend to GitHub Pages» → **Run workflow** → Run
   - از ترمینال: `git commit --allow-empty -m "trigger pages" && git push`
4. وقتی workflow سبز شد (تب Actions)، صفحه‌ی واقعی داشبورد را می‌بینید:
   `https://narimankhaleghi.github.io/goldpulse/`
   در این لحظه پیام «اتصال به API برقرار نشد» طبیعی است — چون Worker هنوز به فرانت
   وصل نیست؛ گام ۴ این را حل می‌کند.

> نکته: workflow فقط وقتی خودکار اجرا می‌شود که تغییرات در مسیرهای `frontend/**`,
> `shared/**` یا خود workflow باشد؛ تغییرات docs این trigger را روشن نمی‌کند.

## گام ۴ — اتصال فرانت به Worker

در فایل `frontend/public/app-config.json` مقدار `apiBaseUrl` را با URL گام ۲ پر کنید:

```json
{ "apiBaseUrl": "https://goldpulse-worker.<your-subdomain>.workers.dev" }
```

سپس:

```bash
cd ~/Downloads/goldpulse
git add frontend/public/app-config.json
git commit -m "config: point frontend to deployed worker"
git push
```

چون تغییر در مسیر `frontend/**` است، Pages خودکار دوباره build و publish می‌کند
(۱–۲ دقیقه در تب Actions). بعد از سبز شدن، داشبورد داده‌ی زنده را نشان می‌دهد:
کارت‌ها، جدول مقایسه، شمارش معکوس تا استعلام بعدی، و زمان آخرین به‌روزرسانی.

## گام ۵ — قفل CORS و توکن ادمین

تا وقتی `ALLOWED_ORIGINS = "*"` است هر سایت دیگری هم می‌تواند API شما را صدا بزند.
قفلش کنید:

```bash
cd ~/Downloads/goldpulse/worker
# در wrangler.toml این خط را ویرایش کنید:
#   ALLOWED_ORIGINS = "https://narimankhaleghi.github.io,http://localhost:5173"
npx wrangler deploy

# توکن ادمین (اختیاری ولی توصیه‌شده) — یک رشته‌ی تصادفی بسازید:
openssl rand -hex 24
npx wrangler secret put ADMIN_TOKEN
# مقدار ساخته‌شده را paste کنید. از این به بعد:
#   POST /api/admin/trigger   با هدر x-admin-token: <توکن>
#   GET  /api/admin/state     با هدر x-admin-token: <توکن>
# بدون ADMIN_TOKEN این دو endpoint همیشه 403 می‌دهند (سطح ادمین خاموش است).
```

تست CORS:

```bash
curl -s -o /dev/null -D - \
  -H "Origin: https://narimankhaleghi.github.io" \
  "https://goldpulse-worker.<your-subdomain>.workers.dev/api/snapshot" | grep -i access-control
# → access-control-allow-origin: https://narimankhaleghi.github.io
```

## گام ۶ — راستی‌آزمایی نهایی (چک‌لیست)

| # | بررسی | فرمان / اقدام | نتیجه‌ی مورد انتظار |
|---|-------|---------------|----------------------|
| 1 | سلام Worker | `curl .../api/health` | `{"ok":true,...}` |
| 2 | snapshot پر | `curl .../api/snapshot` | ردیف منابع + `meta.generated_at` |
| 3 | Cron فعال | داشبورد Cloudflare → goldpulse-worker → Triggers | `* * * * *` |
| 4 | Pages سبز | تب Actions در GitHub | آخرین run «Deploy frontend to GitHub Pages» ✓ |
| 5 | داشبورد | باز کردن URL Pages در مرورگر | کارت‌ها، جدول، شمارش معکوس، زمان آخرین به‌روزرسانی |
| 6 | CORS قفل | فرمان گام ۵ | فقط origin خودتان برگردد |
| 7 | PWA | Chrome → منو → Install app (یا دکمه نصب داخل داشبورد) | نصب می‌شود |
| 8 | موبایل | همان URL روی گوشی | چیدمان کارتی، بدون اسکرول افقی |
| 9 | لاگ زنده در صورت مشکل | `cd worker && npx wrangler tail` | خطاها با کد و source id |

## اگر چیزی کار نکرد

- «اتصال به API برقرار نشد» بعد از گام ۴ → docs/TROUBLESHOOTING.md بخش اول.
- خطاهای npm → docs/TROUBLESHOOTING.md بخش «سه خطای رایج npm».
- منبعی Failed می‌ماند → docs/DATA-SOURCES.md و تب «وضعیت سیستم» در داشبورد.
- لاگ زنده: `cd worker && npx wrangler tail`

## خلاصه‌ی ترتیب قدم‌ها (کپی‌راست)

```
گام ۰: npm config delete omit؟ + npm install-scripts approve + نصب مجدد هر سه ماژول
گام ۱: git pull → npm test → npm --prefix frontend run build
گام ۲: cd worker → npx wrangler login → npx wrangler deploy → یادداشت URL
گام ۳: Settings → Pages → Source: GitHub Actions → Actions → Run workflow
گام ۴: app-config.json ← URL Worker → commit → push → صبر برای Pages سبز
گام ۵: ALLOWED_ORIGINS در wrangler.toml → wrangler deploy → wrangler secret put ADMIN_TOKEN
گام ۶: چک‌لیست راستی‌آزمایی بالا
```
