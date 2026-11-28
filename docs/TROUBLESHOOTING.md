# TROUBLESHOOTING.md — عیب‌یابی سریع

## داشبورد: «اتصال به API برقرار نشد»

1. `frontend/public/app-config.json` → `apiBaseUrl` را با URL واقعی Worker پر کنید و push کنید.
2. Worker را باز کنید: `curl https://...workers.dev/api/health` → اگر `{"ok":true}` برگرداند، مشکل از CORS است: در `wrangler.toml` مقدار `ALLOWED_ORIGINS` را با دامنه Pages ست کنید و `wrangler deploy`.
3. اگر `/api/snapshot` → `503 NO_SNAPSHOT_YET`: اولین چرخه Cron هنوز اجرا نشده یا خطا داشته — چند دقیقه صبر کنید و در تب «وضعیت سیستم» وضعیت منابع را ببینید.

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
- برای تست دستی: `curl "https://...workers.dev/__scheduled"` کار نمی‌کند روی production؛ از admin trigger یا صبر برای tick بعدی استفاده کنید.

## خطای «No storage binding found»

- Binding `STORE` (Durable Object) یا `GOLDPULSE_KV` (KV namespace) را در `wrangler.toml` داشته باشید و migration `new_sqlite_classes` را حذف نکنید؛ بعد `wrangler deploy`.

## قیمت‌ها «قدیمی» هستند ولی Worker سالم است

- اگر همه منابع ok هستند ولی stale نشان داده می‌شود، ساعت سرور/مرورگر شما جلو/عقب است — تازگی با `meta.server_time` جبران می‌شود؛ اگر مشکل ماندگار بود، `FRESHNESS_SEC` را در wrangler.toml افزایش دهید (مثلاً 300).
- در حالت آفلاین/کش Service Worker، بنر «اطلاعات مربوط به زمان … است» طبیعی است.

## موبایل: جدول‌ها جا نمی‌شوند

- زیر ۷۶۰px جدول‌ها به صورت کارت نمایش داده می‌شوند؛ اگر موردی ناجور بود، عرض صفحه را در `components.css` media query تنظیم کنید.

## PWA نصب نمی‌شود

- Chrome: نیاز به HTTPS (Pages پیش‌فرض https است) و بازدید دوم یا تعامل کاربر برای نمایش beforeinstallprompt.
- iOS: فقط از منوی Share → Add to Home Screen (راهنمای داخل برنامه).
- اگر قبلاً نصب شده، پیام دوباره نمایش داده نمی‌شود (درست است).
- پاک کردن «رد کردن» پیام نصب: localStorage → کلید `gp-install-dismissed-at` را پاک کنید.

## تست‌ها محلی

```bash
npm test                                  # همه ۶۵ تست
npx vitest run worker/test/parsers.test.ts  # فقط parserها
```

## لاگ زنده production

```bash
cd worker && npx wrangler tail
```
