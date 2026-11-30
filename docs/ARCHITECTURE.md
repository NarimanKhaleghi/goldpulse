# ARCHITECTURE.md

## Goal

A single central collector owns ALL upstream scraping. User count has **zero** effect on the number
of requests to origin sites. Users always receive a pre-built, edge-cached snapshot.

## Method comparison (why this design)

| Method | Verdict |
|---|---|
| **1. Worker → commit JSON to GitHub → Pages rebuild** | ❌ Rejected: a build/commit per minute is exactly what the spec forbids (Actions minutes, commit spam, 60–120s deploy latency, quota risk). |
| **2. Worker → KV → cached endpoint** | ⚠ Partially viable: KV free tier allows only **1,000 writes/day** < 1,440 needed for per-minute snapshots. Kept as a *fallback* adapter at 2-minute write cadence. |
| **3. Worker → Durable Object (SQLite) + Cache API → cached endpoint** (chosen) | ✅ DO writes are rows on a free-plan SQLite DO (43,200/day trivial); lock support for overlap protection; Cache API absorbs user traffic; zero KV usage in the default mode. |

```
                     ┌──────────────────────────── Cloudflare (free plan) ───────────────────────────┐
                     │                                                                              │
 cron "* * * * *" ──►│  scheduled handler                                                            │
                     │    1. DO lock (TTL 90s) — overlap protection                                  │
                     │    2. planCycle(): sources due by interval, breaker-aware, budget ≤38         │
                     │    3. runCollection(): pool(5) ── fetch+retry+backoff+jitter ──► origins      │
                     │    4. normalize → sanity → snapshot build (Decimal fixed-point)               │
                     │    5. DO write (snapshot + state)                                             │
                     │                                                                              │
 user (browser) ────►│  fetch handler  GET /api/snapshot                                             │
   GitHub Pages UI   │    caches.default.match ──► HIT  (max-age 10s, SWR 50s)                       │
                     │        │ miss                                                                 │
                     │        ▼                                                                      │
                     │    DurableObject "SnapshotStore" (memory → SQLite)  ──► cache.put()           │
                     └──────────────────────────────────────────────────────────────────────────────┘
```

## Data flow (per quote)

```
origin → fetchWithPolicy(timeout, size-cap, retry×backoff+jitter)
       → parse (registry parser, typed ParseError)
       → normalizeQuote (explicit unit/currency/purity; NEVER guessed)
           IRT→IRR ×10 exact · mg→g ×1000 exact · misqal 4.6083g · ozt 31.1034768g
           24k→18k ×0.75 exact (BigInt fixed-point, scale 8, half-even)
       → sanity bounds → state.quotes[key]
       → summarize (freshness window → positivity → MAD outliers → mean/median/min/max)
       → snapshot {meta, gold18, gold24, comparison18, platforms, xaut, usdt, theoretical, sources, usage}
```

## Key invariants

1. **Averages live only in the worker** (`snapshot/build.ts`) — frontend never recomputes; UI and API can't disagree.
2. **Stale ≠ dead:** the last successful price is kept for display (`status:"stale"`) but is excluded from averages with a printed reason.
3. **Per-source freshness:** an item stays fresh for `max(FRESHNESS_SEC, update_interval + 60s)`. A flat window cannot work when sources publish at 60s/120s/300s: Taline (300s) would flip to "stale" for two minutes of every cycle and drop out of the 24k average. `worker/test/snapshot.test.ts` covers this.
4. **Circuit breaker:** 3 consecutive failures → open 120s → single half-open probe; state persists in the DO. Health is seeded from persisted state each cycle, so `consecutive_failures` accumulates across cron runs (covered by `worker/test/collector.test.ts`).4. **Cron reality:** scheduled ≠ exact second. Every cycle records real start/end/duration; `next_cycle_at` is estimated so the UI countdown never lies; a slow cycle is skipped (lock), not stacked.
5. **Unit honesty:** each registry entry declares `currency`, `weight_unit`, `purity`, `price_type` + `price_basis_note`; per-quote overrides are explicit (e.g. TGJU geram18=IRR vs taline=IRT).

## Storage adapters

`worker/src/storage`: `DurableStorageAdapter` (primary) and `KVStorageAdapter` (fallback, write-every-2nd-cycle). Selected by binding presence (`STORE` vs `GOLDPULSE_KV`) at runtime — see wrangler.toml.

## Frontend

Vite + React 18 + TypeScript, RTL, Vazirmatn (self-hosted woff2), dark/light themes, 6 tabs, sortable tables that collapse to cards on mobile, PWA (manifest + Workbox SW: static precache, `/api/snapshot` NetworkFirst with 6s timeout → honest offline banner with data age), install dialog (beforeinstallprompt for Chromium, capability-based iOS guide, 14-day dismissal memory), countdown compensated by `meta.server_time` skew that never goes negative (waiting → delayed states).

### Client polling policy (free-plan guard)

- The snapshot only changes once per 60 s cron cycle, so the client polls **every 60 s**, not faster.
- Hidden tabs do not poll at all; `visibilitychange` / `online` trigger an immediate refresh.
- Each poll sends `If-None-Match: "<generated_at>"`; the Worker answers **304 with an empty body**
  when nothing changed (`worker/test/api.test.ts`), so the common case costs ~0 bytes.
- The countdown fires one extra fetch when a new cycle is due — no per-second traffic.
- Result: one open dashboard ≈ 1 request/minute; the 100k/day free quota covers ~100
  simultaneously-open dashboards (see `COST-ANALYSIS.md`).

## Repo layout

```
frontend/   React UI (GitHub Pages)     worker/    Cloudflare Worker (collector + API + DO)
shared/     types + constants           docs/      deployment, API, data-sources, troubleshooting
```

`shared/src/constants.ts` holds `APP_NAME` — see docs/DATA-SOURCES.md#renaming-the-app for the 6 places involved in a rename.
