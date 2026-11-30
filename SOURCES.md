# SOURCES.md — Research registry of GoldPulse data sources

> Last full verification: **2026-11-29**. Values below were captured live from the deployed
> Cloudflare Worker (`https://goldpulse.thepm.ir/api/snapshot`) unless a row says "sandbox".
> This file mirrors `worker/src/sources/registry.ts`; the code remains the single source of truth.

## Coverage statement (honest numbers)

- **17 sources registered** in the worker (some produce multiple quotes; TGJU alone yields four).
- **11 enabled and reachable from Cloudflare egress**: 4 XAUT/USDT exchanges, 1 USD reference,
  TGJU, Taline (18k + 24k), and 3 Iranian 18k platforms.
- **6 registered but disabled**, each with a documented reason: Bitget, Wallex, Binance PAXG
  (HTTP 403 from Cloudflare), Digikala Gold (403), Melligold (cookie challenge), Nobitex
  (unreachable from our infrastructure).
- **This is NOT full market coverage.** The three Iranian aggregators list ~48 platforms; most
  either block datacenter traffic or expose no stable public price endpoint. Blocked sources stay
  disabled until a live probe succeeds — no price is ever fabricated.

## 1. Global ounce — XAUT/USDT markets

### Enabled and verified from Cloudflare

| source_id | Exchange | Market | Endpoint | Observed 2026-11-29 | Notes |
|---|---|---|---|---|---|
| bybit | Bybit | XAUT/USDT spot | `api.bybit.com/v5/market/tickers?category=spot&symbol=XAUTUSDT` | **3652.70**, bid/ask, volume | retCode=0 required |
| okx | OKX | XAUT-USDT spot | `www.okx.com/api/v5/market/ticker?instId=XAUT-USDT` | **3652.00**, bid/ask, volCcy | ts provided |
| gate | Gate.io | XAUT_USDT spot | `api.gateio.ws/api/v4/spot/tickers?currency_pair=XAUT_USDT` | **3651.85**, bid/ask, base vol | no timestamp |
| kucoin | KuCoin | XAUT-USDT spot | `api.kucoin.com/api/v1/market/orderbook/level1?symbol=XAUT-USDT` | **3652.20**, best bid/ask | L1 orderbook |
| bitfinex | Bitfinex | XAUT/USD | `api-pub.bitfinex.com/v2/ticker/tXAUT:USD` | **3653.40** | USD market → **reference only**, not in XAUT average |
| tgju-xaut | TGJU | tether_gold_xaut | `call1.tgju.org/ajax.json` → `current.tether_gold_xaut` | **3651.46 USD** | reference aggregator |

MEXC was probed and has no XAUTUSDT market (`invalid symbol`) — excluded, not guessed.

**Known flakiness (observed 2026-11-29/30):** `api.bybit.com` intermittently returns **HTTP 403** to
Cloudflare egress while succeeding from other networks. The circuit breaker limits it to one probe
per 120 s, the XAUT average simply continues with the remaining exchanges, and the System tab shows
the failing source honestly. It is intentionally **left enabled** because it does succeed for long
stretches (4 exchanges in the average) and recovers on its own. OKX occasionally answers 429
(`RATE_LIMITED`, retryable) for the same reason — same handling.

### Registered but blocked from Cloudflare egress (disabled)

| source_id | Exchange | Observed status | Reason |
|---|---|---|---|
| bitget | Bitget | **HTTP 403** | api.bitget.com rejects Cloudflare egress; parser + fixture verified, disabled |
| binance-paxg | Binance (PAXG/USDT) | **HTTP 403** | reference token only; also returns 451 in some regions; disabled |
| wallex-xautusdt | Wallex | **HTTP 403 / 525** | api.wallex.ir blocks Cloudflare; disabled |

## 2. Iranian digital gold 24k (token = 1 troy ounce)

| source_id | Platform | Market | Unit | Status 2026-11-29 |
|---|---|---|---|---|
| wallex-xauttmn / wallex-paxgtmn | Wallex | XAUTTMN / PAXGTMN | IRT per ozt | ⛔ **disabled** — api.wallex.ir blocked from Cloudflare |
| nobitex | Nobitex | XAUT-RLS | IRR per ozt | ⛔ **disabled** — `api.nobitex.ir` unreachable (geo/IP policy) |

Because no 24k digital-gold platform is reachable from Cloudflare, the **24k aggregate uses the
two verified market references** (TGJU geram24 and Taline 24k). The UI labels this explicitly and
warns when fewer than the usual number of sources contribute.

## 3. USDT/IRR

| source_id | Platform | Market | Unit | Observed 2026-11-29 |
|---|---|---|---|---|
| tgju-usdt | TGJU | `crypto-tether-irr` | **IRR per USDT** | **2,983,500** ✅ live, 1 source |
| wallex-usdttmn | Wallex | USDTTMN | IRT | ⛔ disabled — HTTP 403 from Cloudflare |
| ArzDigital API | ارزدیجیتال | USDT | IRT | ⚠ requires an API key (`api.arzdigital.com` → 401); free key possible, not integrated |

The old TGJU `usdt-irr` field is **not used**: its value (~273,000 Rial ≈ 27,300 Toman) is
inconsistent with the free market and appears to track a different official rate. The parser uses
`crypto-tether-irr` instead, which matches the market (~2.98M Rial).

Only one USDT source is reachable today; the snapshot therefore carries
`"میانگین تتر از 1 منبع محاسبه شده است"` as an explicit warning rather than hiding the limitation.

## 4. Iranian online gold platforms — sell price (18k)

| source_id | Platform | URL | Method | Unit | Observed 2026-11-29 (raw) | Basis |
|---|---|---|---|---|---|---|
| hamrahgold | همراه گلد | hamrahgold.com | SSR JSON blob (`gold18k` buy/sell) | **IRR per gram** | sell **265,480,000** | sell to customer — Rial confirmed by cross-market check |
| azki | ازکی سرمایه | azkisarmayeh.com/gold | SSR HTML (`.azki-hero-price-digits`, Persian digits) | IRT per gram | **26,430,000 تومان** | last (hero card) |
| gerami | گرمی | gerami.com/gold/ | SSR HTML (div next to «طلای ۱۸ عیار») | IRT per gram | **26,530,253 تومان** | last (ticker) |
| melligold | ملی گلد | melligold.com | SSR (ArvanCloud cookie challenge) | IRT per gram | — | ⛔ disabled — bot wall from our infrastructure |
| digikala-gold | دیجی‌کالا گلد | digikala.com/wealth/... | SSR (bot-protected) | **IRR per milligram** | — | ⛔ disabled — HTTP 403; parser heuristic ready |

## 5. Iranian market reference prices

| source_id | Platform | Method | Unit | Observed 2026-11-29 |
|---|---|---|---|---|
| tgju-geram18 | TGJU | `call1.tgju.org/ajax.json` → `current.geram18` | **IRR per gram** | **265,603,000 ریال** |
| tgju-geram24 | TGJU | `current.geram24` | IRR per gram | **354,134,000 ریال** |
| taline-geram18 | طلاین | homepage, anchor «طلای 18 عیار» + LiteSpeed ESI block | IRT per gram | **26,501,000 تومان** |
| taline-geram24 | طلاین | homepage, anchor «طلای 24 عیار» | IRT per gram | **35,326,000 تومان** |

## 6. Probed but NOT integrated (with reasons — nothing guessed)

| Target | Status | Reason |
|---|---|---|
| iranbroker.net/symbol/geram18, /symbol/usdt-irt | page 200, prices injected via `wp-admin/admin-ajax.php` | Would require reverse-engineering private ajax actions; robots.txt restricts crawlers. Not implemented. |
| rade.ir/gold-platforms | page 200, prices via ajax/wp-json | Research-only (platform discovery), no stable price endpoint identified. |
| laghleman.com | connection failure | Unreachable from our infrastructure; disabled. |
| bitpin.ir API | HTTP 403 | Bot protection. |
| ramzinex.com API | HTTP 403 | Bot protection. |
| ok-ex.io / exir.io | Cloudflare challenge | Blocked. |
| tabdeal.org API | 404 on known paths | Endpoint discovery needed. |
| ArzDigital price API | 401 requires API key | Free tier exists; integrate via secret later. |
| Binance XAUT | — | No XAUT market (only PAXG) — verified. |

## robots.txt / ToS notes (checked 2026-11-29)

- `arzdigital.com/robots.txt`: `Allow: /` for `*`; widget/watchlist paths disallowed — we fetch none.
- `rade.ir/robots.txt`: disallows `/crypto-currency/` and `/*?*`; we only read `/gold-platforms/`
  for research and do **not** scrape rade prices in the worker.
- `iranbroker.net/robots.txt`: long per-bot disallow list; public exchange APIs are used instead of
  scraping iranbroker prices.
- Exchange public ticker APIs (Bybit/OKX/Gate/KuCoin/Bitfinex/TGJU/Taline) are public,
  unauthenticated market-data endpoints. We send a descriptive User-Agent, cap response sizes, and
  use exponential backoff with jitter.
- No CAPTCHA bypass, no auth circumvention, no private endpoints. Blocked targets are marked
  disabled — never bypassed.

## Update intervals (worker registry)

| Class | Sources | Interval |
|---|---|---|
| Global XAUT + USD reference | bybit, okx, gate, kucoin, bitfinex | 60s |
| Iranian platforms | hamrahgold, azki, gerami | 60s |
| TGJU references + USDT | tgju (4 quotes, one call) | 120s |
| Taline references | taline-geram18, taline-geram24 | 300s (LiteSpeed-cached) |

## Freshness per source class

A quote counts as fresh for `max(FRESHNESS_SEC=180s, update_interval + 60s)`:

| Class | Interval | Freshness window |
|---|---|---|
| Global exchanges + Iranian platforms | 60s | 180s (global) |
| TGJU references + USDT | 120s | 180s (global) |
| Taline references | 300s | **360s** |

Without this, Taline would be "stale" for 120s of every 300s cycle and the 24k average would flap between 2 and 1 sources.

## Verification checklist for adding a platform

1. Find the real purchase page (not an aggregator) and confirm buy/sell price, karat, weight unit,
   currency, and whether fees are included.
2. Probe with `curl` + browser-equivalent headers from **Cloudflare's egress**, not only locally;
   check `robots.txt`.
3. Capture a real fixture into `worker/test/fixtures/` and write the parser + a test asserting the
   captured value.
4. Register in `worker/src/sources/registry.ts` with explicit `currency`/`weight_unit`/`purity`/
   `price_type` and sane `sanity` bounds.
5. Run the full test suite, then one live cycle, and only then flip `enabled: true`.
