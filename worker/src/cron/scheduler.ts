/**
 * Cron scheduling: which sources run in this cycle, overlap protection and
 * usage accounting. The cron trigger fires every 60s; each invocation
 * decides its own source batch based on per-source update intervals.
 */
import type { CollectorState, SourceHealth } from "../../../shared/src/types.ts";
import type { SourceDef } from "../sources/types.ts";
import { REGISTRY } from "../sources/registry.ts";

export interface CyclePlan {
  planned: SourceDef[];
  skipped: Array<{ source_id: string; reason: string }>;
}

export function defaultState(): CollectorState {
  return {
    last_attempt_at: {},
    quotes: {},
    prev_prices: {},
    health: {},
    breaker: {},
    usage: { date: utcDate(), cron_runs: 0, external_requests: 0, successes: 0, failures: 0 },
  };
}

export function utcDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Plan the batch for this cycle: due sources, breaker-aware, budget-capped. */
export function planCycle(
  state: CollectorState,
  nowMs: number,
  attemptBudget: number,
  registry: SourceDef[] = REGISTRY
): CyclePlan {
  const planned: SourceDef[] = [];
  const skipped: CyclePlan["skipped"] = [];
  let budget = attemptBudget;
  const due = registry
    .filter((d) => d.enabled)
    .filter((d) => {
      const last = state.last_attempt_at[d.source_id] ?? 0;
      return nowMs - last >= d.update_interval_sec * 1000;
    })
    .sort((a, b) => (state.last_attempt_at[a.source_id] ?? 0) - (state.last_attempt_at[b.source_id] ?? 0));

  for (const d of registry) {
    if (!d.enabled) skipped.push({ source_id: d.source_id, reason: "disabled in registry" });
  }
  for (const d of due) {
    const b = state.breaker[d.source_id];
    if (b && b.open_until > nowMs) {
      skipped.push({ source_id: d.source_id, reason: `circuit open until ${new Date(b.open_until).toISOString()}` });
      continue;
    }
    if (d.attempts > budget) {
      skipped.push({ source_id: d.source_id, reason: "attempt budget exhausted" });
      continue;
    }
    budget -= d.attempts;
    planned.push(d);
  }
  return { planned, skipped };
}

/** Merge per-cycle health updates into persistent state. */
export function mergeHealth(state: CollectorState, updates: Map<string, SourceHealth>): void {
  for (const [id, h] of updates) state.health[id] = h;
}

/** Bump usage counters with automatic UTC-day rollover. */
export function bumpUsage(
  state: CollectorState,
  deltas: { cron_runs?: number; external_requests?: number; successes?: number; failures?: number }
): void {
  const today = utcDate();
  if (state.usage.date !== today) {
    state.usage = { date: today, cron_runs: 0, external_requests: 0, successes: 0, failures: 0 };
  }
  state.usage.cron_runs += deltas.cron_runs ?? 0;
  state.usage.external_requests += deltas.external_requests ?? 0;
  state.usage.successes += deltas.successes ?? 0;
  state.usage.failures += deltas.failures ?? 0;
}
