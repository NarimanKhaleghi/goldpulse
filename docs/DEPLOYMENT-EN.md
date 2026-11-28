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

The output prints the Worker hostnames, e.g. `https://goldpulse-worker.<subdomain>.workers.dev`.
If that hostname is broken for your account, attach a custom domain (see §5) and use it instead —
this deployment uses `https://goldpulse.thepm.ir`.

### Recommended right after deploying

```bash
# Admin token (optional but recommended; without it admin endpoints return 403)
npx wrangler secret put ADMIN_TOKEN     # enter a long random string

# Restrict CORS to your Pages origin
# edit ALLOWED_ORIGINS in worker/wrangler.toml, e.g.
# ALLOWED_ORIGINS = "https://narimankhaleghi.github.io,http://localhost:5173,http://localhost:4173,https://goldpulse.thepm.ir"
# then run: npx wrangler deploy
```

Verify: `curl https://goldpulse.thepm.ir/api/health` → `{"ok":true,...}`
After one minute `/api/snapshot` should be populated (the cron fires every minute).
Cron status: Cloudflare dashboard → Workers → goldpulse-worker → Triggers.

## 3) Deploy the frontend to GitHub Pages (owner-account step)

This repository currently uses the legacy **Deploy from a branch** source (`main` / root).
Publish the built app into the repository root:

```bash
./scripts/publish-pages.sh
git add index.html assets fonts icons app-config.json manifest.webmanifest sw.js workbox-*.js .nojekyll
git commit -m "build: publish dashboard to repository root"
git push
```

URL: `https://<username>.github.io/goldpulse/`

Alternative: set `Settings → Pages → Source` to **GitHub Actions**. Then
`.github/workflows/pages.yml` builds and publishes `frontend/dist` on every push, and the publish
script becomes optional. The workflow detects the legacy mode and skips itself, so it never shows a
false failure while the branch source is active.

### Point the frontend at your Worker

Edit `frontend/public/app-config.json`:

```json
{ "apiBaseUrl": "https://goldpulse.thepm.ir" }
```

Commit + push, then re-run `scripts/publish-pages.sh` if Pages is on the branch source.
(Without this, the dashboard shows "cannot reach API".)

## 4) CI

`.github/workflows/ci.yml` runs tests + typecheck + build on every push — zero configuration.

## 5) Custom domain (optional)

- Pages: `Settings → Pages → Custom domain`
- Worker: Cloudflare dashboard → Workers → goldpulse-worker → Settings → Domains & Routes

A Worker custom domain is also the workaround when the account's `*.workers.dev` hostname returns
HTTP 500 with Cloudflare error 1101. The custom domain serves the same Worker directly.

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
publish-pages.sh (branch source) or Pages → Source: GitHub Actions →
app-config.json ← Worker URL → push → dashboard is live
```
