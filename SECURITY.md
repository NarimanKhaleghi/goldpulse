# SECURITY.md

## Threat model

GoldPulse is a **public, read-only price dashboard**. Assets to protect:
1. Upstream source goodwill (never spam/abuse origins),
2. Data integrity (no poisoned/fabricated prices),
3. The admin surface,
4. User browsers (no XSS/injection from scraped content).

## Implemented controls

- **Secrets never in the frontend or repo.** The only optional secret (`ADMIN_TOKEN`) lives in Cloudflare Secrets (`wrangler secret put ADMIN_TOKEN`). `app-config.json` contains only a public URL.
- **Admin endpoints disabled unless a token is set** (`/api/admin/*` → 403). Token compared in constant time; no CORS headers on admin responses.
- **Public API exposes only the pre-computed snapshot** — no health internals beyond what is intended, no stack traces, error messages capped to 140–160 chars.
- **SSRF-proof collectors:** fetch URLs come ONLY from the compiled registry — there is no user-supplied URL anywhere in the request path.
- **Response hardening:** per-source timeout (≤8s), per-source byte caps (`max_bytes`), status-code classification (403/404 → no retry), and typed errors. Scraped HTML is processed with **regex only — never `eval`, never a DOM parser executing scripts**; Persian/Arabic digits normalized before numeric parsing.
- **Data integrity:** every price passes sanity bounds (per-asset min/max in normalized units), positivity checks, freshness windows, and MAD outlier detection. Exclusions are reported with reasons (never silently dropped). Numbers travel as exact decimal strings (BigInt fixed-point) — no float drift.
- **Cache discipline:** snapshots served with `Cache-Control: max-age=10, stale-while-revalidate=50`; stale prices are flagged in the data model and can never enter live averages.
- **DoS posture:** user traffic hits the edge cache; the DO is touched only on misses; the cron cycle is serialized by a DO lock with TTL; per-cycle subrequest budget (38/50).
- **robots/ToS compliance:** see SOURCES.md — no CAPTCHA/auth bypass; blocked sources are disabled, not circumvented.

## Recommendations after public launch

1. `ALLOWED_ORIGINS` is already locked to the production Pages origin plus local dev servers
   (`https://narimankhaleghi.github.io,http://localhost:5173,http://localhost:4173,https://goldpulse.thepm.ir`);
   add any future custom domain there instead of using `"*"`.
2. Set `ADMIN_TOKEN` (long random string) or leave admin disabled.
3. Consider Cloudflare WAF free rules to rate-limit `/api/*` if traffic spikes.
4. Keep `npm audit` / dependabot on; CI runs tests on every push.
5. Run `npm run smoke` after every deployment — it verifies health, snapshot schema, CORS,
   `app-config.json`, the Pages artifact and the PWA files from the public internet.
