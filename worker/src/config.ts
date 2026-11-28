/**
 * Runtime configuration from environment variables with safe defaults.
 */
import type { WorkerEnv } from "./storage/index.ts";

export interface WorkerConfig {
  updateIntervalSec: number;
  freshnessSec: number;
  attemptBudget: number;
  concurrency: number;
  breakerThreshold: number;
  breakerCooldownMs: number;
  lockTtlMs: number;
}

export function loadConfig(env: WorkerEnv): WorkerConfig {
  const num = (s: string | undefined, dflt: number): number => {
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : dflt;
  };
  return {
    // Cloudflare cron minimum is 60s on the free plan.
    updateIntervalSec: Math.max(60, num(env.UPDATE_INTERVAL_SEC, 60)),
    freshnessSec: num(env.FRESHNESS_SEC, 180),
    // Subrequest limit on the free plan is 50/invocation; leave headroom for
    // the DO write + cache ops. Sources use attempts=2, so 38/2 = 19 sources max.
    attemptBudget: 38,
    // Free plan: max 6 simultaneous outgoing connections.
    concurrency: 5,
    breakerThreshold: 3,
    breakerCooldownMs: 120_000,
    lockTtlMs: 90_000,
  };
}
