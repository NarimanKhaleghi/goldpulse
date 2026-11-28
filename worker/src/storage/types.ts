/**
 * Storage abstraction: Durable Object (primary) or Workers KV (fallback).
 * The KV fallback intentionally writes at most once every N cycles because
 * the KV free tier allows only 1,000 writes/day - see COST-ANALYSIS.md.
 */
import type { CollectorState, Snapshot } from "../../../shared/src/types.ts";

export interface StorageAdapter {
  readState(): Promise<CollectorState | null>;
  writeState(state: CollectorState): Promise<void>;
  writeSnapshot(snapshot: Snapshot, state: CollectorState): Promise<void>;
  readSnapshot(): Promise<Snapshot | null>;
  /** true when the lock was acquired for this cycle */
  acquireLock(cycleId: string, ttlMs: number): Promise<boolean>;
  releaseLock(cycleId: string): Promise<void>;
}

export function defaultState(): CollectorState {
  return {
    last_attempt_at: {},
    quotes: {},
    prev_prices: {},
    health: {},
    breaker: {},
    usage: {
      date: new Date().toISOString().slice(0, 10),
      cron_runs: 0,
      external_requests: 0,
      successes: 0,
      failures: 0,
    },
  };
}
