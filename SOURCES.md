# SOURCES.md — Research registry of GoldPulse data sources

> Last full verification: **2026-11-28** (all "observed" values below were captured live on this date
> from the locations/tools documented). This file is the human-readable mirror of
> `worker/src/sources/registry.ts` — the code is the single source of truth for the running system.

## Coverage statement (honest numbers)

- Platforms listed by the three Iranian aggregators (ArzDigital = **48 entries**, Rade, IranBroker): researched and cross-referenced.
- **20 sources registered** in the worker: **14 enabled** (9 JSON APIs + 5 HTML-SSR), **3 registered-but-disabled** pending live verification, plus per-quote splits (Wallex alone yields 4 quotes).
- **14 sources verified reachable and parseable from this project's infrastructure** on 2026-11-28.
- **This is NOT a claim of full market coverage.** Several platforms block non-browser traffic
  (ArvanCloud/Cloudflare challenges) and are listed below with their exact status. Enabling them
  requires a verification run from Cloudflare's network after deployment (see docs/DATA-SOURCES.md).

## 1. Global ounce — XAUT/USDT markets (all verified ✅)

| source_id | Exchange | Market | Endpoint | Observed 2026-11-28 | Notes |
|---|---|---|---|---|---|
| bybit | Bybit | XAUT/USDT spot | `api.bybit.com/v5/market/tickers?category=spot&symbol=XAUTUSDT` | last **3651.92**, bid 3651.92, ask 3651.99, vol 1435.7 XAUt | retCode=0 required |
| okx | OKX | XAUT-USDT spot | `www.okx.com/api/v5/market/ticker?instId=XAUT-USDT` | last **3652.3**, bid/ask, volCcy 6.78M | ts provided |
| gate | Gate.io | XAUT_USDT spot | `api.gateio.ws/api/v4/spot/tickers?currency_pair=XAUT_USDT` | last **3652.27**, bid/ask, base vol 2017 | no timestamp in response |
| bitget | Bitget | XAUTUSDT spot | `api.bitget.com/api/v2/spot/market/tickers?symbol=XAUTUSDT` | last **3652.42**, bid/ask, vol 2562 | ts provided |
| kucoin | KuCoin | XAUT-USDT spot | `api.kucoin.com/api/v1/market/orderbook/level1?symbol=XAUT-USDT` | price **3652.62**, best bid/ask | L1 orderbook |
| wallex-xautusdt | Wallex (والکس) | XAUT/USDT | `api.wallex.ir/v1/markets` | last **3649.10** | same call yields 4 quotes |
| binance-paxg | Binance | PAXG/USDT | `api.binance.com/api/v3/ticker/24hr?symbol=PAXGUSDT` | last **3649.85** | **reference token**, excluded from XAUT average; may return HTTP 451 in some regions |
| bitfinex | Bitfinex | XAUT/USD | `api-pub.bitfinex.com/v2/ticker/tXAUT:USD` | last **3651.4** | USD market → reference only |
| tgju-xaut | TGJU | tether_gold_xaut | `call1.tgju.org/ajax.json` → `current.tether_gold_xaut` | **3652.29 USD** | reference aggregator |

**MEXC was probed and does NOT have XAUTUSDT** (`invalid symbol`) — excluded, not guessed.

## 2. Iranian digital gold 24k (token = 1 troy ounce) ✅

| source_id | Platform | Market | Unit | Observed 2026-11-28 |
|---|---|---|---|---|
| wallex-xauttmn | Wallex | XAUTTMN | IRT per ozt | **1,075,200,000 تومان** (= 345.68M IRR/gram 24k) |
| wallex-paxgtmn | Wallex | PAXGTMN | IRT per ozt | **1,079,116,655 تومان** |
| nobitex | Nobitex | XAUT-RLS | IRR per ozt | ⛔ **disabled** — `api.nobitex.ir` unreachable from our sandbox (connection refused; likely geo/IP policy). Enable after live verification from Cloudflare. |

## 3. USDT/IRR ✅ (only 1 live source today)

| source_id | Platform | Market | Unit | Observed 2026-11-28 |
|---|---|---|---|---|
| wallex-usdttmn | Wallex | USDTTMN | IRT | **294,000 تومان** (= 2,940,000 IRR) |
| tgju `usdt-irr` | TGJU | usdt-irr | ambiguous | ❌ **skipped by design** — value 273,000 Rial (≈27,300 Toman) is inconsistent with the free market (~294k) and appears to track a different (official/Sana-like) rate. We do not guess units. |
| ArzDigital API | ارزدیجیتال | USDT | IRT | ⚠ live page shows **296,044 تومان**; public API requires an API key (`api.arzdigital.com` → 401 X-API-Key). Free key registration is possible manually; parser ready once a key exists (worker secret `ARZDIGITAL_API_KEY`). |

## 4. Iranian online gold platforms — sell price (18k) ✅

| source_id | Platform | URL | Method | Unit | Observed 2026-11-28 (raw) | Basis |
|---|---|---|---|---|---|---|
| hamrahgold | همراه گلد | hamrahgold.com | SSR JSON blob (`gold18k` buy/sell) | **IRR per gram** | buy 259,270,000 / sell **260,420,000** (≈26.0M تومان) | sell — verified Rial via cross-market MAD check (the system itself flagged a ×10 unit error during live testing and this was corrected) |
| azki | ازکی سرمایه | azkisarmayeh.com/gold | SSR HTML (`.azki-hero-price-digits`, Persian digits) | IRT per gram | **۲۵,۹۰۹,۰۰۰ تومان** | last (hero card, no buy/sell label) |
| gerami | گرمی | gerami.com/gold/ | SSR HTML (div next to «طلای ۱۸ عیار») | IRT per gram | **26,005,121 تومان** | last (ticker) |
| melligold | ملی گلد | melligold.com | SSR (ArvanCloud cookie challenge) | IRT per gram | **25,875,221 تومان** observed via rendered page | ⛔ disabled here — cookie-challenge bot wall from our infra; fee 0.5%+0.5% documented |
| digikala-gold | دیجی‌کالا گلد | digikala.com/wealth/landing/digital-gold/ | SSR (bot-protected) | **IRR per milligram** | **261,136 ریال/میلی‌گرم** (= 261.1M ریال/گرم ۱۸ع) | ⛔ disabled — HTTP 403 from our infra; parser heuristic ready |

## 5. Iranian market reference prices ✅

| source_id | Platform | Method | Unit | Observed 2026-11-28 |
|---|---|---|---|---|
| tgju-geram18 | TGJU | `call1.tgju.org/ajax.json` → `current.geram18` | **IRR per gram** | **257,978,000 ریال** (≈25.8M تومان) — Rial confirmed by cross-check |
| tgju-geram24 | TGJU | `current.geram24` | IRR per gram | **343,967,000 ریال** |
| taline-geram18 | طلاین | homepage, anchor «طلای 18 عیار» + LiteSpeed ESI block (cache timestamp extracted) | IRT per gram | **25,955,000 تومان** |
| taline-geram24 | طلاین | homepage, anchor «طلای 24 عیار» | IRT per gram | **34,610,000 تومان** |

## 6. Probed but NOT integrated (with reasons — nothing guessed, nothing fabricated)

| Target | Status | Reason |
|---|---|---|
| iranbroker.net/symbol/geram18, /symbol/usdt-irt | page loads (200) but prices are injected via `wp-admin/admin-ajax.php` (JS), no SSR numbers; `/symbol/tether-gold/` → 404 | Would require reverse-engineering their private ajax actions; robots.txt restricts many crawlers. Not implemented in v1. |
| rade.ir/gold-platforms | page 200 but platform prices load via ajax/wp-json | Research-only (platform discovery), no price endpoint identified. |
| laghleman.com | DNS/connection failure from sandbox (`000`) | Unreachable from our infra; disabled. |
| bitpin.ir API | HTTP 403 (UA-independent) | Bot protection; candidate for post-deploy verification. |
| ramzinex.com API | HTTP 403 | Bot protection. |
| ok-ex.io / exir.io | Cloudflare "Attention Required" challenge | Blocked. |
| tabdeal.org API | 404 on known paths | Endpoint discovery needed. |
| ArzDigital price API | 401 requires API key | Free tier exists; integrate via secret later. |
| Binance XAUT | — | Binance has no XAUT market (only PAXG) — verified. |

## robots.txt / ToS notes (checked 2026-11-28)

- `arzdigital.com/robots.txt`: `Allow: /` for `*` (gold-platforms page allowed); widget/watchlist paths disallowed — we fetch none of those.
- `rade.ir/robots.txt`: disallows `/crypto-currency/` and `/*?*` — we only read `/gold-platforms/` for research and do **not** scrape rade prices in the worker.
- `iranbroker.net/robots.txt`: long per-bot disallow list; public exchange APIs of crypto exchanges are used instead of scraping iranbroker prices.
- Exchange public ticker APIs (Bybit/OKX/Gate/Bitget/KuCoin/Binance/Bitfinex/Wallex/TGJU ajax) are published, public, unauthenticated market-data endpoints; we send a descriptive User-Agent, cap response sizes, and respect rate limits with exponential backoff.
- No CAPTCHA bypass, no auth circumvention, no private endpoints. Blocked targets are marked disabled — never bypassed.

## Update intervals (worker registry)

| Class | Sources | Interval |
|---|---|---|
| Global XAUT + PAXG + USD refs | bybit, okx, gate, bitget, kucoin, wallex, binance-paxg, bitfinex | 60s |
| Digital gold + USDT | wallex (4 quotes, one call) | 60s |
| Iranian platforms | hamrahgold, azki, gerami | 60s |
| TGJU references | tgju | 120s |
| Taline references | taline-geram18, taline-geram24 | 300s (LiteSpeed-cached anyway) |

## Verification checklist for adding a platform

1. Find the real purchase page (not an aggregator) and confirm buy/sell price, karat, weight unit, currency.
2. Probe with `curl` + browser-equivalent headers; check `robots.txt`.
3. Capture a real fixture into `worker/test/fixtures/` and write the parser + a test asserting the captured value.
4. Register in `worker/src/sources/registry.ts` with explicit `currency`/`weight_unit`/`purity`/`price_type` and sane `sanity` bounds.
5. Run the full test suite, then one live cycle (`npm run dev:worker` + `curl /__scheduled`), and only then flip `enabled: true` — see docs/DATA-SOURCES.md.
