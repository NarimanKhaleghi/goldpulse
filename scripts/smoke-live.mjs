#!/usr/bin/env node
/**
 * Live smoke test: verifies the deployed Worker API, CORS, GitHub Pages
 * artifact and PWA files. Read-only; safe to run in CI or after a deploy.
 *
 *   npm run smoke
 *   API_BASE=https://... SITE_BASE=https://.../ npm run smoke
 */
const API = (process.env.API_BASE ?? "https://goldpulse.thepm.ir").replace(/\/+$/, "");
const SITE = (process.env.SITE_BASE ?? "https://narimankhaleghi.github.io/goldpulse/").replace(/\/+$/, "") + "/";

let failed = 0;
let passed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ok   ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function get(url, init = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  return res;
}

async function main() {
  console.log(`API : ${API}`);
  console.log(`SITE: ${SITE}\n`);

  const health = await get(`${API}/api/health`);
  const healthJson = await health.json().catch(() => ({}));
  check("GET /api/health → 200", health.status === 200);
  check("health.ok === true", healthJson.ok === true, healthJson.app ?? "");

  const snapRes = await get(`${API}/api/snapshot`, { headers: { Origin: "https://narimankhaleghi.github.io" } });
  const snap = await snapRes.json().catch(() => ({}));
  check("GET /api/snapshot → 200", snapRes.status === 200);
  check("snapshot has meta.generated_at", Boolean(snap?.meta?.generated_at), snap?.meta?.generated_at ?? "");
  check("snapshot has sources[]", Array.isArray(snap?.sources) && snap.sources.length >= 10, `${snap?.sources?.length ?? 0} sources`);
  check("snapshot has platforms[]", Array.isArray(snap?.platforms) && snap.platforms.length > 0);
  check("gold18 average > 0", Number(snap?.gold18?.avg_rial_per_gram) > 0, snap?.gold18?.avg_rial_per_gram ?? "");
  check("gold24 average > 0", Number(snap?.gold24?.avg_rial_per_gram) > 0, snap?.gold24?.avg_rial_per_gram ?? "");
  check("usdt average > 0", Number(snap?.usdt?.avg_irr_per_usdt) > 0, snap?.usdt?.avg_irr_per_usdt ?? "");
  check("xaut average > 0", Number(snap?.xaut?.avg_usd_per_ozt) > 0, snap?.xaut?.avg_usd_per_ozt ?? "");
  check("theoretical 18k > 0", Number(snap?.theoretical?.gold18_irr_per_gram) > 0, snap?.theoretical?.gold18_irr_per_gram ?? "");
  check("every source has health.status", (snap?.sources ?? []).every((s) => typeof s?.health?.status === "string"));
  const ageSec = (Date.now() - Date.parse(snap?.meta?.generated_at ?? 0)) / 1000;
  check("snapshot age < 300s", Number.isFinite(ageSec) && ageSec >= 0 && ageSec < 300, `${ageSec.toFixed(0)}s`);

  const allow = snapRes.headers.get("access-control-allow-origin");
  check("CORS allows the Pages origin", allow === "https://narimankhaleghi.github.io" || allow === "*", allow ?? "missing");

  // Conditional requests: the free-plan guard. A matching ETag must cost 0 bytes.
  const etag = snapRes.headers.get("etag");
  check("snapshot sends an ETag", Boolean(etag), etag ?? "missing");
  if (etag) {
    const cond = await get(`${API}/api/snapshot`, { headers: { "if-none-match": etag } });
    const body = await cond.text();
    check("conditional request → 304", cond.status === 304, String(cond.status));
    check("304 carries no body", body.length === 0, `${body.length} bytes`);
    const again = await get(`${API}/api/snapshot`);
    check("cache is not poisoned by the 304", again.status === 200 && (await again.json())?.meta?.generated_at === snap?.meta?.generated_at);
  }

  const cfg = await get(`${API}/api/config`);
  const cfgJson = await cfg.json().catch(() => ({}));
  check("GET /api/config → 200", cfg.status === 200);
  check("config exposes update interval", Number(cfgJson.updateIntervalSec) >= 60, String(cfgJson.updateIntervalSec ?? ""));

  const page = await get(SITE);
  const html = await page.text();
  check("Pages index → 200", page.status === 200);
  check("Pages serves the React app", html.includes("GoldPulse") && html.includes("assets/index-"));
  check("Pages is not the Jekyll README", !html.includes("jekyll-theme"));

  const appCfg = await get(`${SITE}app-config.json`);
  const appCfgJson = await appCfg.json().catch(() => ({}));
  check("app-config.json → 200", appCfg.status === 200);
  check("app-config points at the API", String(appCfgJson.apiBaseUrl ?? "").replace(/\/+$/, "") === API, appCfgJson.apiBaseUrl ?? "");
  check("app-config has no workers.dev hostname", !String(appCfgJson.apiBaseUrl ?? "").includes("workers.dev"));

  const manifest = await get(`${SITE}manifest.webmanifest`);
  const manifestJson = await manifest.json().catch(() => ({}));
  check("manifest.webmanifest → 200", manifest.status === 200);
  check("manifest has 192 + 512 icons", (manifestJson.icons ?? []).some((i) => i.sizes === "192x192") && (manifestJson.icons ?? []).some((i) => i.sizes === "512x512"));

  const sw = await get(`${SITE}sw.js`);
  check("service worker → 200", sw.status === 200);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("smoke test crashed:", e);
  process.exit(1);
});
