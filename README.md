<div dir="ltr">

# GoldPulse

**Real-time monitoring of Iran's online gold market.** Live sell prices from Iranian gold platforms,
the global ounce (XAUT/USDT from multiple exchanges), USDT/IRR, and a theoretically-computed global
18k price — all standardized to **Rial per gram** and served from a single cached snapshot. 

**Frontend:** GitHub Pages (static PWA) · **Data pipeline:** Cloudflare Workers (free plan) with a
per-minute Cron Trigger, Durable Object storage and edge caching.
**Zero user-triggered scraping:** 1000 users cost exactly the same upstream requests as 1 user.

> راهنمای فارسی: [README.fa.md](README.fa.md) · مستندات استقرار: [docs/DEPLOYMENT-FA.md](docs/DEPLOYMENT-FA.md)

## Feature highlights

- 6 dashboard tabs: 18k platforms · 24k digital gold · unified 18k-equivalent comparison · global ounce · USDT/IRR · system health
- Headline cards: XAUT average, domestic 18k average, **theoretical global 18k price** + domestic premium/discount badge
- Exact arithmetic: BigInt fixed-point decimals (scale 8, half-even) — Toman↔Rial ×10, mg→g ×1000, misqal 4.6083 g, troy ounce 31.1034768 g, 18↔24 karat — all unit-tested against independent Python-Decimal references
- Smart averaging: freshness windows, sanity bounds, **MAD outlier detection with published exclusion reasons** (it even caught a real ×10 unit error during live testing), median, low-sample warnings. The MAD test is only applied from 4 samples up and only when a value is also ≥5% away from the median — with 3 quotes it would otherwise drop a legitimate platform for being 0.3% off.
- Resilience: per-source timeout/byte-cap, exponential backoff + jitter, circuit breaker with half-open probing, per-cycle subrequest budget, DO lock against cron overlap
- Professional RTL UI (Vazirmatn, dark/light, Persian/English digits), sortable tables → card layout on mobile, countdown to next cycle (skew-corrected, never negative), offline banner with honest data age
- Real PWA: installable (Chromium prompt + iOS visual guide), offline shell, `app-config.json` runtime API URL
- Full transparency: system tab shows every source's status, latency, last error, exclusion list, and daily usage counters

## Architecture (free plan, no cost)

```
cron * * * * *  ──►  Cloudflare Worker (scheduled)
                      plan due sources → fetch (retry/backoff/breaker, ≤38 subrequests, pool of 5)
                      → normalize + validate → snapshot (Durable Object, SQLite)
user browser ────►  GitHub Pages UI ──► GET /api/snapshot ──► edge cache (10s SWR) ──► DO on miss
```

Design rationale and the rejected alternatives (GitHub-commit-per-minute, KV-only) are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Free-plan quota math is in
[COST-ANALYSIS.md](COST-ANALYSIS.md).

## Live deployment

- **Dashboard:** https://narimankhaleghi.github.io/goldpulse/
- **API:** https://goldpulse.thepm.ir (`/api/health`, `/api/snapshot`)

The Worker is served from the custom domain `goldpulse.thepm.ir`; `*.workers.dev` is not used.

## Quick start

```bash
npm install && npm test                    # 81 tests, all green
cd worker && npx wrangler login && npx wrangler deploy
# → prints the workers.dev hostname; attach a custom domain for a stable URL
```

GitHub Pages: **Source: GitHub Actions**. `.github/workflows/pages.yml` builds `frontend/dist`
and deploys it on every push that touches `frontend/**` or `shared/**`.
`scripts/publish-pages.sh` additionally writes the built app into the repository root; that root
artifact is only used if the Pages source is ever switched back to **Deploy from a branch**.
Point the UI at your Worker via `frontend/public/app-config.json`.

Full zero-to-live guide: [docs/DEPLOYMENT-EN.md](docs/DEPLOYMENT-EN.md) · API reference:
[docs/API.md](docs/API.md) · adding sources: [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md)

## Data sources (verified 2026-11-28)

| Group | Sources |
|---|---|
| Global XAUT/USDT | Bybit · OKX · Gate.io · Bitget · KuCoin · Wallex (+ Binance PAXG & Bitfinex XAUT/USD as references) |
| Iranian digital gold 24k | TGJU geram24 · Taline 24k (reference prices; no 24k platform is reachable from Cloudflare) |
| Iranian platforms (18k) | Hamrahgold (sell) · Azki · Gerami |
| Iranian references | TGJU (geram18/geram24, Rial) · Taline (18k/24k) |
| USDT/IRR | TGJU `crypto-tether-irr` (Wallex is geo-blocked from Cloudflare) |

Registered-but-disabled with documented reasons (bot protection / unreachable): Melligold,
Digikala Gold, Nobitex, Laghleman, Bitpin, Ramzinex, OK-EX, Exir, Tabdeal, ArzDigital-API.
**Nothing is fabricated** — blocked sources stay disabled until a live verification succeeds.
Full research log: [SOURCES.md](SOURCES.md).

## Project structure

```
frontend/   React 18 + Vite + TS + vite-plugin-pwa (RTL, dark/light, 6 tabs)
worker/     Cloudflare Worker: collectors, parsers, normalizers, calculations, storage, cron, api
shared/     types + constants (APP_NAME lives here — rename guide in docs)
docs/       ARCHITECTURE · API · DATA-SOURCES · DEPLOYMENT (EN/FA) · TROUBLESHOOTING
SOURCES.md  full source research registry   · COST-ANALYSIS.md free-tier budget · SECURITY.md
```

## Testing

- `npm test` — 81 Vitest tests: decimal/units/purity/ounce math vs Python-Decimal references,
  stats (freshness, MAD, mean/median), every parser against **real captured fixtures**, registry
  constraints (subrequest budget, timeouts, byte caps), snapshot aggregation rules.
- Type-safe end to end (`tsc --noEmit` in worker and frontend), frontend production build verified.
- Live smoke-tested: one real cron cycle via `wrangler dev` produced a populated snapshot from 11/14
  sources with all failures gracefully reported.

## Author

Built with ❤️ by **Nariman Khaleghi** — the dashboard footer says it in Persian, as it should.

License: MIT — see [LICENSE](LICENSE).

</div>
