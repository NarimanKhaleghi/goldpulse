/**
 * One full acquisition cycle: lock -> plan -> collect -> normalize ->
 * build snapshot -> publish. Any single-source failure stays contained.
 */
import type { WorkerEnv } from "../storage/index.ts";
import { getStorage, defaultState } from "../storage/index.ts";
import { loadConfig } from "../config.ts";
import { planCycle, mergeHealth, bumpUsage } from "./scheduler.ts";
import { runCollection } from "../collectors/collector.ts";
import { buildSnapshot } from "../snapshot/build.ts";

export interface CycleSummary {
  started: boolean;
  reason?: string;
  cycle_id?: string;
  duration_ms?: number;
  new_quotes?: number;
  successes?: number;
  failures?: number;
  skipped?: Array<{ source_id: string; reason: string }>;
  snapshot_at?: string;
}

export async function runCycle(env: WorkerEnv): Promise<CycleSummary> {
  const t0 = Date.now();
  const cfg = loadConfig(env);
  const store = getStorage(env);
  const cycleId = `cycle-${t0}-${Math.random().toString(36).slice(2, 8)}`;

  const acquired = await store.acquireLock(cycleId, cfg.lockTtlMs);
  if (!acquired) {
    return { started: false, reason: "previous cycle still holding the lock" };
  }
  try {
    const state = (await store.readState()) ?? defaultState();
    const plan = planCycle(state, t0, cfg.attemptBudget);

    // mark attempts up-front so a crash cannot cause immediate re-runs
    for (const d of plan.planned) state.last_attempt_at[d.source_id] = t0;
    bumpUsage(state, { cron_runs: 1 });

    const result = await runCollection(
      plan.planned,
      state,
      {
        concurrency: cfg.concurrency,
        breakerThreshold: cfg.breakerThreshold,
        breakerCooldownMs: cfg.breakerCooldownMs,
      },
      cfg.attemptBudget
    );

    // merge new quotes into the persistent store
    for (const c of result.quotes) state.quotes[c.key] = c.quote;
    mergeHealth(state, result.healths);
    bumpUsage(state, {
      external_requests: result.attempts,
      successes: result.successes,
      failures: result.failures,
    });

    const duration = Date.now() - t0;
    state.last_cycle = {
      cycle_id: cycleId,
      started_at: new Date(t0).toISOString(),
      finished_at: new Date().toISOString(),
      duration_ms: duration,
    };

    const { snapshot } = buildSnapshot({
      state,
      nowMs: Date.now(),
      updateIntervalSec: cfg.updateIntervalSec,
      freshnessSec: cfg.freshnessSec,
      cycleId,
      cycleDurationMs: duration,
      storageBackend: env.STORE ? "durable_object" : env.GOLDPULSE_KV ? "kv" : "none",
      cycleHealths: result.healths,
    });

    await store.writeSnapshot(snapshot, state);

    return {
      started: true,
      cycle_id: cycleId,
      duration_ms: duration,
      new_quotes: result.quotes.length,
      successes: result.successes,
      failures: result.failures,
      skipped: result.skipped,
      snapshot_at: snapshot.meta.generated_at,
    };
  } finally {
    await store.releaseLock(cycleId);
  }
}
