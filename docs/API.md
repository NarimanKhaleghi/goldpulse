# API.md

Base URL: `https://goldpulse.thepm.ir` (custom domain; the `*.workers.dev` hostname is not used).
`ALLOWED_ORIGINS` in `wrangler.toml` lists the browser origins allowed by CORS.

## GET /api/snapshot

The single public data document. Cached at the edge (`max-age=10, stale-while-revalidate=50`), ETag = `"meta.generated_at"` (supports `If-None-Match` → **304 with an empty body**, `cache-control: no-store` so the empty 304 can never be stored as the document). The Worker also drops any cache entry that is not a 200 with a JSON body.

```jsonc
{
  "meta": {
    "app_name": "GoldPulse", "version": 1,
    "generated_at": "2026-11-28T07:57:47.603Z",
    "server_time": "...",            // client clock-skew correction
    "next_cycle_at": "...",          // estimated next cron → countdown
    "cycle_duration_ms": 6150,
    "freshness_sec": 180,
    "update_interval_sec": 60,
    "storage": "durable_object",     // durable_object | kv | none (diagnostics)
  },
  "gold18": { "avg_rial_per_gram": "259777070", "median_...": ..., "min/max", "valid_count": 3,
              "total_count": 3, "excluded": [{"source_id","value","reason"}], "warning?" },
  "gold24": { ...same shape... },
  "comparison18": { ...18k-equivalent of every purchasable quote... },
  "platforms": [ { "source_id", "platform_name", "purity": 18, "rial_per_gram": "260260000",
                   "raw_price": "260260000", "raw_currency": "IRR", "price_type": "sell",
                   "price_basis_note": "...", "fetched_at", "status": "ok|stale",
                   "change_pct_vs_prev": "-0.06", "in_average": true, "excluded_reason?",
                   "logo_url", "link" } ],
  "xaut": { "quotes": [ { "exchange", "token": "XAUT|PAXG", "currency": "USDT|USD",
                          "price_usdt_per_ozt", "bid", "ask", "spread_pct", "volume",
                          "in_average", "excluded_reason" } ],
            "avg/median/min/max_usd_per_ozt", "valid_count", "excluded", "warning?" },
  "usdt": { "quotes": [ { "exchange", "irr_per_usdt", "raw_price", "raw_currency" } ],
            "avg/median/min/max_irr_per_usdt", "valid_count", "excluded", "warning?" },
  "theoretical": { "gold18_irr_per_gram", "gold24_irr_per_gram",
                   "domestic_minus_global_pct", "note" },
  "sources": [ { "source_id", "platform_name", "acquisition_method", "asset_type", "enabled",
                 "update_interval_sec", "health": { "status", "last_success_at", "last_failure_at",
                 "last_error": { "code", "message", "timestamp", "attempts", "duration_ms" },
                 "latency_ms", "consecutive_failures" } } ],
  "usage": { "date": "2026-11-28", "cron_runs", "external_requests", "successes", "failures" }
}
```

All monetary values are **exact decimal strings** in **Rial** (unless the field name says `usdt_per_ozt`).
`503 {"error":"NO_SNAPSHOT_YET"}` until the first cron cycle has published.

## GET /api/health

`{"ok":true,"app":"GoldPulse","ts":"..."}` — liveness only, no storage access.

## GET /api/config

App metadata for the UI: name, intervals, freshness window, whether admin/CORS are configured.

## POST /api/admin/trigger  *(admin)*

Header: `Authorization: Bearer $ADMIN_TOKEN` (or `x-admin-token`). Runs one collection cycle now.
**Disabled (403) unless the ADMIN_TOKEN secret exists.**

## GET /api/admin/state *(admin)*

Raw collector state: per-source attempt times, breaker states, usage counters, last cycle timings.

## GET /

Small JSON index (app name + endpoint list).

## Error codes emitted by collectors (visible in `sources[].health.last_error.code`)

`TIMEOUT` · `NETWORK_ERROR` · `HTTP_403_FORBIDDEN` · `HTTP_404_NOT_FOUND` · `RATE_LIMITED` ·
`HTTP_5xx` · `RESPONSE_TOO_LARGE` · `EMPTY_BODY` · `BAD_JSON` · `NO_MATCH` · `INVALID_NUMBER` ·
`UNEXPECTED_SHAPE` · `OUT_OF_SANITY_RANGE` · `NON_POSITIVE_PRICE`
