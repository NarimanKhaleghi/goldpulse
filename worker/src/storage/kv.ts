/**
 * KV-backed fallback storage (used when the DO binding is absent).
 * Quota math (free plan): 1,000 writes/day. Writing the snapshot every
 * minute would need 1,440 - so in KV mode we persist every Nth cycle
 * (default 2 => ~720 writes/day) and skip the distributed lock.
 */
import type { CollectorState, Snapshot } from "../../../shared/src/types.ts";
import type { StorageAdapter } from "./types.ts";

export class KVStorageAdapter implements StorageAdapter {
  private writes = 0;

  constructor(
    private kv: KVNamespace,
    private writeEveryNCycles = 2
  ) {}

  async readState(): Promise<CollectorState | null> {
    const raw = await this.kv.get<CollectorState>("state", "json");
    return raw ?? null;
  }

  async writeState(state: CollectorState): Promise<void> {
    await this.kv.put("state", JSON.stringify(state));
  }

  async writeSnapshot(snapshot: Snapshot, state: CollectorState): Promise<void> {
    this.writes++;
    await this.kv.put("snapshot", JSON.stringify(snapshot), { expirationTtl: 172800 });
    if (this.writes % this.writeEveryNCycles === 0) {
      await this.kv.put("state", JSON.stringify(state));
    }
  }

  async readSnapshot(): Promise<Snapshot | null> {
    const raw = await this.kv.get<Snapshot>("snapshot", "json");
    return raw ?? null;
  }

  async acquireLock(_cycleId: string, _ttlMs: number): Promise<boolean> {
    // Cron Triggers execute in a single location per account, so overlap is
    // already bounded; documented trade-off of KV mode (see ARCHITECTURE.md).
    return true;
  }

  async releaseLock(_cycleId: string): Promise<void> {
    /* no-op in KV mode */
  }
}
