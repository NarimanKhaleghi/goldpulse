# TROUBLESHOOTING.md — عیب‌یابی سریع

## سه خطای رایج npm روی سیستم خودتان (قبل از هر چیز این‌ها را رفع کنید)

این سه خطا مربوط به محیط محلی شماست، نه به کد repo (روی CI با Node 20 همه‌ی ۷۸ تست و build سبز است):

### ۱) `npm test` → فقط `Bus error`

`node_modules` خراب است (معمولاً یک `npm install` نیمه‌کاره که با Ctrl+C قطع شده) یا thread-pool ویتست روی سیستم شما کرش می‌کند. هر دو با این درمان حل می‌شود (config فعلی repo هم `pool: "forks"` دارد که خودش مصون از این کرش است):

```bash
cd ~/Downloads/goldpulse
rm -rf node_modules package-lock.json frontend/node_modules worker/node_modules
npm install --include=optional --no-audit --no-fund
npm --prefix frontend install --include=optional --no-audit --no-fund
npm --prefix worker install --include=optional --no-audit --no-fund
npm test
```

### ۲) `TS1010: '*/' expected` در `node_modules/postcss/lib/postcss.d.ts`

فایل `postcss.d.ts` روی سیستم شما **ناقص دانلود/استخراج شده** (در نسخه سالم، جمله‌ی «Indicates that PostCSS should add annotation comments…» چند خط ادامه دارد). نصب مجدد کامل درستش می‌کند:

```bash
cd ~/Downloads/goldpulse
rm -rf frontend/node_modules
npm --prefix frontend install --include=optional --no-audit --no-fund
npm --prefix frontend run typecheck
```

### ۳) `The package "@cloudflare/workerd-linux-64" could not be found` هنگام `wrangler login/deploy`

باینری پلتفرم workerd نصب نشده است. دو علت رایج: npm جدید (۱۱.۱۹+) اسکریپت‌های postinstall را تا وقتی تأیید نشوند اجرا نمی‌کند، یا تنظیم `omit=optional` فعال است.

```bash
# ۱) ببینید optional ها حذف می‌شوند یا نه:
npm config get omit        # اگر کلمه optional در خروجی بود:
npm config delete omit

# ۲) اجازه‌ی اجرای اسکریپت‌های نصب:
npm install-scripts ls
npm install-scripts approve esbuild
npm install-scripts approve workerd

# ۳) نصب مجدد worker:
cd ~/Downloads/goldpulse/worker
rm -rf node_modules
npm install --include=optional --no-audit --no-fund
npx wrangler --version     # باید مثل 4.169.0 جواب بدهد
```

اگر باز هم همان خطا آمد، باینری را مستقیم نصب کنید (شماره نسخه باید با workerd نصب‌شده یکی باشد؛ از `npm ls workerd` بگیرید — در repo فعلی `1.20261127.1` است):

```bash
npm install --include=optional --no-save @cloudflare/workerd-linux-64@1.20261127.1
```

## داشبورد: «اتصال به API برقرار نشد»

1. `frontend/public/app-config.json` → `apiBaseUrl` را با آدرس واقعی Worker پر کنید (در استقرار فعلی `https://goldpulse.thepm.ir`) و بعد از build دوباره publish کنید.
2. Worker را باز کنید: `curl https://goldpulse.thepm.ir/api/health` → اگر `{"ok":true}` برگرداند، مشکل از CORS است: در `wrangler.toml` مقدار `ALLOWED_ORIGINS` را با دامنه Pages ست کنید و `wrangler deploy`.
3. اگر `/api/snapshot` → `503 NO_SNAPSHOT_YET`: اولین چرخه Cron هنوز اجرا نشده یا خطا داشته — چند دقیقه صبر کنید و در تب «وضعیت سیستم» وضعیت منابع را ببینید.
4. صفحه‌ی Pages محتوای README را نشان می‌دهد (نه برنامه) → Settings → Pages → Source را روی **GitHub Actions** بگذارید و run «Deploy frontend to GitHub Pages» را سبز کنید؛ یا اگر branch source می‌خواهید، `./scripts/publish-pages.sh` را اجرا و خروجی ریشه را push کنید (docs/DEPLOYMENT-FA.md گام ۳).

## یک منبع مدام Failed است

- کد خطا را در تب وضعیت سیستم ببینید:
  - `HTTP_403_FORBIDDEN` / challenge → سایت ربات‌ها را بلاک کرده؛ از زیرساخت Cloudflare دوباره امتحان کنید (`POST /api/admin/trigger`)؛ اگر ادامه داشت، منبع را `enabled:false` نگه دارید.
  - `NO_MATCH` / `UNEXPECTED_SHAPE` → ساختار سایت عوض شده؛ fixture جدید + به‌روزرسانی Parser (docs/DATA-SOURCES.md).
  - `OUT_OF_SANITY_RANGE` → معمولاً خطای واحد (تومان/ریال) یا عدد پرت؛ با مقایسه متقاطع تأیید کنید.
  - `TIMEOUT` → منبع کند است؛ `timeout_ms` را بالا نبرید بی‌دلیل — Circuit Breaker خودش فشار را کم می‌کند.
- Circuit Breaker بعد از ۳ خطا ۱۲۰ ثانیه منبع را باز می‌کند؛ وضعیت در `/api/admin/state`.

## Cron اجرا نمی‌شود

- داشبورد Cloudflare → Workers → goldpulse-worker → Logs/Triggers را چک کنید.
- فقط ۵ Cron Trigger در کل اکانت رایگان مجاز است — اگر Worker دیگری cron دارد، یکی را حذف کنید.
- برای تست دستی: `curl "https://.../__scheduled"` کار نمی‌کند روی production؛ از admin trigger یا صبر برای tick بعدی استفاده کنید.

## خطای «No storage binding found»

- Binding `STORE` (Durable Object) یا `GOLDPULSE_KV` (KV namespace) را در `wrangler.toml` داشته باشید و migration `new_sqlite_classes` را حذف نکنید؛ بعد `wrangler deploy`.

## قیمت‌ها «قدیمی» هستند ولی Worker سالم است
- اگر همه منابع ok هستند ولی stale نشان داده می‌شود، ساعت سرور/مرورگر شما جلو/عقب است — تازگی با `meta.server_time` جبران می‌شود؛ اگر مشکل ماندگار بود، `FRESHNESS_SEC` را در wrangler.toml افزایش دهید (مثلاً 300).
- در حالت آفلاین/کش Service Worker، بنر «اطلاعات مربوط به زمان … است» طبیعی است.

## `/api/snapshot` خطای 500 با پیام «Unexpected end of JSON input» می‌دهد

- این خطا در نسخه‌های قدیمی رخ می‌داد: پاسخ ۳۰۴ خالی توسط Cache API ذخیره می‌شد و درخواست بعدی تلاش می‌کرد همان بدنه‌ی خالی را parse کند.
- رفع شد: ۳۰۴ با `cache-control: no-store` ارسال می‌شود و Worker هر ورودی کش که ۲۰۰ با بدنه‌ی JSON معتبر نباشد را حذف و از Durable Object می‌خواند (`worker/test/api.test.ts`).
- اگر باز هم دیدید، `npm run smoke` را اجرا کنید؛ سه بررسی «conditional request → 304»، «304 carries no body» و «cache is not poisoned by the 304» باید سبز باشند.

## موبایل: جدول‌ها جا نمی‌شوند

- زیر ۷۶۰px جدول‌ها به صورت کارت نمایش داده می‌شوند؛ اگر موردی ناجور بود، عرض صفحه را در `components.css` media query تنظیم کنید.

## PWA نصب نمی‌شود

- Chrome: نیاز به HTTPS (Pages پیش‌فرض https است) و بازدید دوم یا تعامل کاربر برای نمایش beforeinstallprompt.
- iOS: فقط از منوی Share → Add to Home Screen (راهنمای داخل برنامه).
- اگر قبلاً نصب شده، پیام دوباره نمایش داده نمی‌شود (درست است).
- پاک کردن «رد کردن» پیام نصب: localStorage → کلید `gp-install-dismissed-at` را پاک کنید.

## تست‌ها محلی

```bash
npm test                                  # همه ۷۸ تست
npx vitest run worker/test/parsers.test.ts  # فقط parserها
```

## لاگ زنده production

```bash
cd worker && npx wrangler tail
```
