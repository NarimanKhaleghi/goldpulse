# DATA-SOURCES.md — افزودن منبع جدید، تغییر Parser و تغییر نام برنامه

## افزودن منبع جدید (چک‌لیست کامل)

1. **تحقیق**: صفحه واقعی خرید/فروش را پیدا کن؛ عیار، وزن، واحد پول و اینکه قیمت «فروش به مشتری» است یا «خرید» را دقیق مشخص کن. `robots.txt` را ببین (SOURCES.md بخش قوانین).
2. **Probe زنده**: با curl و هدر مرورگر بزن؛ اگر پاسخ JSON عمومی است عالی، وگرنه HTML SSR را بررسی کن (عدد داخل HTML باشد نه JS). اگر بلاک شد → `enabled: false` + ثبت دلیل؛ هرگز دور نزن.
3. **Fixture واقعی**: پاسخ خام را در `worker/test/fixtures/<name>.json|html` ذخیره کن.
4. **Parser + تست**: در `worker/src/sources/registry.ts` تعریف منبع را با `parse()` اضافه کن و در `worker/test/parsers.test.ts` مقدار واقعی fixture را assert کن.
5. **واحدها را صریح تعریف کن**: `currency` (IRR/IRT/USD/USDT)، `weight_unit` (gram/milligram/misqal/ozt)، `purity`، `price_type` و `price_basis_note`. اگر مطمئن نیستی تومان است یا ریال، با مقایسه متقاطع (tgju/ارزدیجیتال/سایر پلتفرم‌ها) بررسی کن — سیستم MAD خطای ×۱۰ را زنده شناسایی می‌کند اما نباید به آن وابسته بمانیم.
6. **sanity bounds**: بازه منطقی مقدارِ نرمال‌شده (مثلاً ۱۸ع ریال/گرم بین `1e8` و `1e10`).
7. **اجرای کامل**: `npm test` → سپس یک چرخه واقعی (`npm run dev:worker` و `curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"`) → فقط بعد از تأیید زنده `enabled: true`.

### الگوی منبع JSON
```ts
{
  source_id: "example", platform_name: "مثال",
  website_url: "https://example.ir", price_page_url: "https://example.ir/gold",
  acquisition_method: "json_api", asset_type: "platform_gold", purity: 18,
  weight_unit: "gram", currency: "IRT", price_type: "sell",
  enabled: true, update_interval_sec: 60, timeout_ms: 7000, attempts: 2,
  sanity: { min: "100000000", max: "10000000000" },
  max_bytes: 400_000,
  request: { url: "https://api.example.ir/prices", headers: { Accept: "application/json" } },
  parse(body) {
    const j = parseJson<Record<string, unknown>>(body);
    return { quotes: [{ price: jsonStr(j, "data.gold18.sell") }] };
  },
}
```

### چند quote از یک درخواست (مثل Wallex)
`parse()` می‌تواند چند quote با `key` متمایز برگرداند و هر کدام `overrides` مستقل (asset/currency/purity/sanity) داشته باشد — سلامت هر quote جداگانه بررسی می‌شود.

## تغییر یک Parser وقتی ساختار سایت عوض شد

- خطا در تب «وضعیت سیستم» دیده می‌شود (`last_error.code = NO_MATCH|UNEXPECTED_SHAPE|...`).
- Fixture جدید بگیر، regex/selector جدید بنویس، تست را آپدیت کن، deploy.
- اگر سایت موقتاً خطا می‌دهد: نیازی به تغییر نیست — Retry → Circuit Breaker (۱۲۰s) → وضعیت Degraded/Failed در UI شفاف است و میانگین از منبع خراب پاک می‌ماند.

## Renaming the app (GoldPulse → هر نام دیگر)

نام فقط در این ۶ نقطه است:
1. `shared/src/constants.ts` → `APP_NAME`, `APP_NAME_FA`, `APP_TAGLINE_FA`, `AUTHOR_FA`
2. `package.json` (ریشه) → `"name"`
3. `frontend/package.json` → `"name"`
4. `worker/wrangler.toml` → `name` (نام سرویس Worker)
5. `frontend/vite.config.ts` → `manifest.name/short_name`
6. `frontend/index.html` → `<title>`
Footer (امضای سازنده) از `AUTHOR_FA` در constants می‌آید.

## تعیین آدرس API برای فرانت

`frontend/public/app-config.json` → `{"apiBaseUrl": "https://goldpulse-worker.<subdomain>.workers.dev"}` — بدون rebuild؟ لازم است یک deploy جدید Pages (فایل استاتیک است)؛ همین یک فایل تغییر می‌کند. مقدار خالی = همان‌دامنه (وقتی UI را خود Worker سرو کند).

## فعال‌سازی منابع غیرفعال (digikala/melligold/nobitex/…)

بعد از استقرار Worker روی شبکه Cloudflare، یک چرخه واقعی اجرا کن (`POST /api/admin/trigger`)، خطای هر منبع را در `/api/admin/state` ببین؛ اگر پاسخ سالم بود، parser را با fixture زنده تثبیت کن و `enabled: true` کن.
