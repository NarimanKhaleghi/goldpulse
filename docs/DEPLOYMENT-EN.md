# Deploying GoldPulse from scratch (English)

> Written so that someone who has never touched Cloudflare can go live in ~20 minutes.
> Only the last two steps require the account owner; everything else is terminal work.

## 0) Prerequisites

- Node.js 18+ (20 preferred) — `node -v`
- Free [Cloudflare](https://dash.cloudflare.com) and GitHub accounts
- This repository (clone or fork)

## 1) Local install & tests

```bash
git clone https://github.com/NarimanKhaleghi/goldpulse.git
cd goldpulse
npm install                      # typescript + vitest
npm test                         # 65 calculation/parser tests must pass

npm --prefix frontend install
npm --prefix frontend run typecheck
npm --prefix frontend run build  # output: frontend/dist

npm --prefix worker install
npm --prefix worker run typecheck
```

Run the Worker locally (emulated Durable Object, no login required):

```bash
cd worker
npx wrangler dev --test-scheduled
# in a second terminal:
curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"   # manual collection cycle
curl http://localhost:8787/api/snapshot                   # the price document
```

## 2) Deploy the Worker to Cloudflare (owner-account step)

```bash
cd worker
npx wrangler login          # browser opens; click Allow
npx wrangler deploy         # creates Worker + Cron Trigger + Durable Object
```

The output prints your URL, e.g. `https://goldpulse-worker.<subdomain>.workers.dev` — **keep it**.

### Recommended right after deploying

```bash
# Admin token (optional but recommended; without it admin endpoints return 403)
npx wrangler secret put ADMIN_TOKEN     # enter a long random string

# Restrict CORS to your Pages origin
# edit ALLOWED_ORIGINS in worker/wrangler.toml, e.g.
# ALLOWED_ORIGINS = "https://NarimanKhaleghi.github.io,http://localhost:5173"
# then run: npx wrangler deploy
```

Verify: `curl https://goldpulse-worker.<subdomain>.workers.dev/api/health` → `{"ok":true,...}`
After one minute `/api/snapshot` should be populated (the cron fires every minute).
Cron status: Cloudflare dashboard → Workers → goldpulse-worker → Triggers.

## 3) Deploy the frontend to GitHub Pages (owner-account step)

1. Open the repo on GitHub → `Settings → Pages`.
2. Under **Source** choose **GitHub Actions** (not "deploy from a branch").
3. Done. `.github/workflows/pages.yml` builds & publishes the frontend on every push to `main`.
   URL: `https://<username>.github.io/goldpulse/`

### Point the frontend at your Worker

Edit `frontend/public/app-config.json`:

```json
{ "apiBaseUrl": "https://goldpulse-worker.<subdomain>.workers.dev" }
```

Commit + push → Pages redeploys. (Without this, the dashboard shows "cannot reach API".)

## 4) CI

`.github/workflows/ci.yml` runs tests + typecheck + build on every push — zero configuration.

## 5) Custom domain (optional)

- Pages: `Settings → Pages → Custom domain`
- Worker: Cloudflare dashboard → Workers → goldpulse-worker → Settings → Domains & Routes

## 6) PWA

Nothing to enable: `manifest.webmanifest` and the Service Worker are built automatically.
Chrome: menu → "Install app" (or the install button inside the dashboard).
iOS Safari: Share → Add to Home Screen (an in-app visual guide is shown).

## 7) Changing timing values

`worker/wrangler.toml`:
- `crons = ["* * * * *"]` — per-minute collection (free-plan minimum)
- `UPDATE_INTERVAL_SEC = "60"` — collection cadence
- `FRESHNESS_SEC = "180"` — price freshness window for averages

Apply with `npx wrangler deploy`.

## Order of operations

```
clone → npm test → wrangler login → wrangler deploy → (secret + CORS) →
GitHub Settings → Pages → Source: GitHub Actions →
app-config.json ← Worker URL → push → dashboard is live
```
