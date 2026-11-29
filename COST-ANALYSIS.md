# COST-ANALYSIS.md — Real free-plan budget of GoldPulse

> Limits verified against Cloudflare docs on **2026-11-28** (Workers limits / KV free tier / R2 pricing pages).

## Platform limits used in this analysis (Workers Free)

| Resource | Free limit | GoldPulse usage |
|---|---|---|
| Worker requests | 100,000/day | snapshot GETs + admin calls |
| CPU time per invocation (HTTP **and** Cron) | 10 ms | parsing ~15 small payloads ≈ 1–3 ms |
| Subrequests per invocation | 50 | bounded by attempt budget **38** |
| Simultaneous outgoing connections | 6 | concurrency pool = **5** |
| Cron Triggers | 5 per account | 1 (`* * * * *`) |
| Durable Objects (SQLite) | available on free plan (100 DOs, 5 GB) | 1 DO (`SnapshotStore`) |
| KV writes | **1,000/day** | ⚠ KV mode writes every 2nd cycle only |
| KV reads | 100,000/day | fallback path only |
| R2 | needs a payment card on file | not used (kept out of the default architecture on purpose) |

## Per-cycle math (cron every 60s)

- Sources due per cycle: **11 enabled** (Bitget/Wallex/Binance are disabled because Cloudflare
  egress receives 403). Per-source `attempts = 2` (initial + 1 retry) → worst-case external
  subrequests **22**.
- Some sources are slower than the cron tick: TGJU runs every 120s, Taline every 300s, so a typical
  minute needs ~9 requests, not 11.
- Storage: 1 DO write (+1 lock +1 unlock) ≈ 3 → total ≤ **25** of the 50-subrequest limit.
- Wall clock: parallel pool of 5, per-attempt timeout ≤ 8s, backoff ≤ ~1.1s → worst cycle ≈ 20s
  < 30s cron window; slow cycles are protected by the DO lock (next tick is skipped, never stacked).
- KV reads/writes: **zero** in DO mode. In KV mode: 1 snapshot write per cycle would be 1,440/day
  > 1,000 quota → the KV adapter writes every **2nd cycle = 720 writes/day** (+ state merged) and
  the lock is a no-op (documented trade-off: single-location cron execution).

## User-traffic math (the part that can actually hit a limit)

User requests are served from the **edge cache** (`Cache-Control: max-age=10, stale-while-revalidate=50`). A cache hit costs one Worker invocation and **zero** subrequests/DO calls.

| Scenario (16h active day, poll every 25s) | Worker invocations/day | DO reads (cache misses) | Verdict on free plan |
|---|---|---|---|
| 10 concurrent users | 23,040 | ~230–2,300 | ✅ comfortable |
| 50 concurrent users | 115,200 | ~1,150–11,500 | ⚠ 100k invocations/day exceeded; DO fine |
| 500 concurrent users | 1.15M | ~11,500 | ❌ needs paid plan or longer poll/cache TTL |

Mitigations already built in: ETag/304 support, browser-side countdown (no per-second requests), visibility-based polling (background tabs don't poll), and `max-age` caching.
If the project outgrows the free tier, the honest options are: Workers Paid ($5/mo), longer cache TTLs, or a GitHub-Actions JSON mirror at lower frequency.

## Usage monitoring (implemented)

- `state.usage` (per UTC day): `cron_runs`, `external_requests`, `successes`, `failures` — visible in the UI (تب وضعیت سیستم) and via `GET /api/admin/state`.
- Per-cycle: attempted/succeeded/failed per source with error codes — persisted in the snapshot (`sources[].health`).

## Monthly estimates (30 days, DO mode)

| Item | Count |
|---|---|
| Cron cycles | 43,200 |
| External requests (typical, 1 attempt/source) | ≈ **384,000** |
| External requests (worst case, every attempt retried) | ≈ **950,000** |
| DO writes | 43,200 (1 row each) — well inside DO free limits |
| KV reads/writes | 0 |
| Cost | **$0** |

## Measured load probe (2026-11-29)

`node scripts/load-test.mjs` hits the public snapshot endpoint exactly like a browser does (same
URL, so edge cache is in play). Results are appended here after each deployment; the command is
reproducible and exits non-zero on any non-200 response.

<!-- LOAD-TEST-RESULTS -->

## What is explicitly NOT free-proof

- 500+ concurrent pollers (see table above).
- Enabling every blocked Iranian platform may require paid egress patterns — none assumed here.
- R2/D1 alternatives were rejected for the default path: R2 requires a card on file; DO (SQLite) does not.
