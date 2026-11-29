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

Every snapshot GET is one **Worker invocation** (Cloudflare's free plan does not edge-cache JSON
without a Cache Rule). Inside the Worker the response comes from the Cache API, so a hit costs
**zero** subrequests and **zero** DO reads — but it still counts against the 100,000/day quota.
What the frontend does to keep that number small:

- polls every **60 s**, matching the cron cadence (polling faster cannot reveal newer data);
- **does not poll while the tab is hidden** (it refreshes immediately on `visibilitychange`);
- sends `If-None-Match`, so an unchanged snapshot returns **304 with an empty body**;
- drives the countdown locally (no per-second requests).

| Scenario | Worker invocations/day | Verdict on the free plan |
|---|---|---|
| 1 tab open 24h | 1,440 | ✅ |
| 1 tab open 16h (typical) | 960 | ✅ |
| 20 concurrent tabs, 16h/day | 19,200 | ✅ |
| 100 concurrent tabs, 16h/day | 96,000 | ⚠ at the 100k/day ceiling |
| ~30,000 short visits/day (≈3 requests each) | 90,000 | ⚠ at the ceiling |
| 500 concurrent tabs | 480,000 | ❌ needs Workers Paid ($5/mo) or an edge Cache Rule |

So the honest free-tier ceiling is **roughly 100 simultaneously-open dashboards**, or a few tens of
thousands of short visits per day. Two mitigations exist and are **not** enabled by default:

1. **Edge Cache Rule** (owner action, dashboard): `Cache Rules → /api/snapshot → Eligible for cache,
   Edge TTL 10s`. Cached responses are served *without* invoking the Worker, removing the quota
   concern entirely. Trade-off: `meta.server_time` can be up to the TTL stale, so the countdown may
   show "waiting" a few seconds early; keep the TTL ≤ 10 s to stay invisible.
2. **Workers Paid** ($5/mo, 10M requests) if the dashboard becomes popular.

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

### Results — 2026-11-29, from a single residential client (Tehran → CF `FRA`)

| Probe | Requests | Concurrency | Statuses | p50 | p95 | p99 | Throughput |
|---|---|---|---|---|---|---|---|
| cached snapshot | 200 | 20 | 200×200 | 434 ms | 976 ms | 1,062 ms | 38 req/s |
| cached snapshot | 1,000 | 50 | 970×200, 30 client timeouts | 322 ms | 3,004 ms | 20,001 ms | 27 req/s |
| **cache-bust** (DO read each) | 300 | 25 | 300×200 | 265 ms | 629 ms | 749 ms | 75 req/s |
| cached snapshot (curl) | 400 | 20 | 400×200 | 1,613 ms | 2,961 ms | 8,505 ms | — |
| `/api/health` (curl, 100 B) | 200 | 50 | 200×200 | 593 ms | 677 ms | 716 ms | — |
| `/api/snapshot` (curl, 27 KB) | 200 | 50 | 200×200 | 2,517 ms | 6,229 ms | 12,823 ms | — |

Single-request breakdown: snapshot is **26,953 bytes**; cached `0.49 s` total vs cache-bust `0.84 s`,
so a DO read adds ≈ `0.35 s` and the rest is TLS + RTT (~`250 ms` Iran→Frankfurt).

**Interpretation, stated plainly:**

- Every response was HTTP 200 — no 5xx, no rate limiting, no Worker errors, in any probe.
- The 30 failures in the 1,000/50 run were **client-side `AbortSignal` timeouts (20 s)**, not server
  errors: the same URL at concurrency 25 answered 300/300 at 75 req/s.
- Latency at concurrency 50 is dominated by the client's own link: `/api/health` (100 B) is also
  593 ms at p50, and the 27 KB snapshot scales with bytes, not with Worker work.
- Therefore these numbers measure **one client's connection**, not edge capacity. A single
  residential line cannot honestly benchmark 1,000 or 10,000 concurrent users, and this report
  does not claim it does.
- The binding constraint for this architecture is not throughput but the **100,000 requests/day**
  free quota (see the table above), which the frontend's 60 s conditional polling keeps inside the
  free plan for ~100 simultaneously-open dashboards.

## What is explicitly NOT free-proof

- 500+ concurrent pollers (see table above).
- Enabling every blocked Iranian platform may require paid egress patterns — none assumed here.
- R2/D1 alternatives were rejected for the default path: R2 requires a card on file; DO (SQLite) does not.
