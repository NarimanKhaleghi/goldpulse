#!/usr/bin/env node
/**
 * Small load probe for the public snapshot endpoint.
 *
 *   node scripts/load-test.mjs --requests 200 --concurrency 20
 *   node scripts/load-test.mjs --requests 1000 --concurrency 50 --cache-bust
 *
 * Default mode reuses the same URL (what real users do: edge cache hit).
 * --cache-bust appends a unique query, forcing cache misses + DO reads — a
 * worst-case measurement, not the normal path.
 */
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const url = (process.env.API_BASE ?? "https://goldpulse.thepm.ir").replace(/\/+$/, "") + "/api/snapshot";
const total = Number(opt("requests", 200));
const concurrency = Math.max(1, Number(opt("concurrency", 20)));
const bust = args.includes("--cache-bust");

const latencies = [];
const statuses = {};
let next = 0;

async function worker() {
  while (next < total) {
    const n = next++;
    const target = bust ? `${url}?lt=${Date.now()}-${n}` : url;
    const t0 = performance.now();
    try {
      const res = await fetch(target, { signal: AbortSignal.timeout(20_000) });
      await res.arrayBuffer();
      statuses[res.status] = (statuses[res.status] ?? 0) + 1;
    } catch {
      statuses.ERR = (statuses.ERR ?? 0) + 1;
    }
    latencies.push(performance.now() - t0);
  }
}

const t0 = performance.now();
await Promise.all(Array.from({ length: concurrency }, worker));
const wall = (performance.now() - t0) / 1000;
latencies.sort((a, b) => a - b);
const pct = (p) => latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))] ?? 0;

console.log(`url=${url}${bust ? " (cache-bust)" : ""}`);
console.log(`requests=${total} concurrency=${concurrency} wall=${wall.toFixed(2)}s rps=${(total / wall).toFixed(1)}`);
console.log(`statuses=${JSON.stringify(statuses)}`);
console.log(`p50=${pct(50).toFixed(0)}ms p95=${pct(95).toFixed(0)}ms p99=${pct(99).toFixed(0)}ms max=${pct(100).toFixed(0)}ms`);
process.exit(statuses.ERR || Object.keys(statuses).some((s) => s !== "200") ? 1 : 0);
