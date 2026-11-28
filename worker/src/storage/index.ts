/**
 * Storage adapter selector: DO when bound, KV as fallback.
 */
import type { CollectorState, Snapshot } from "../../../shared/src/types.ts";
import type { StorageAdapter } from "./types.ts";
import { KVStorageAdapter } from "./kv.ts";

export { defaultState } from "./types.ts";

export interface WorkerEnv {
  /** Durable Object namespace binding (primary). */
  STORE?: DurableObjectNamespace;
  /** KV namespace binding (fallback). */
  GOLDPULSE_KV?: KVNamespace;
  /** Comma-separated CORS origins or "*". */
  ALLOWED_ORIGINS?: string;
  /** Admin bearer token (secret). */
  ADMIN_TOKEN?: string;
  UPDATE_INTERVAL_SEC?: string;
  FRESHNESS_SEC?: string;
}

export function getStorage(env: WorkerEnv): StorageAdapter {
  if (env.STORE) {
    return new DurableStorageAdapter(env.STORE);
  }
  if (env.GOLDPULSE_KV) {
    return new KVStorageAdapter(env.GOLDPULSE_KV, 2);
  }
  throw new Error(
    "No storage binding found. Add a Durable Object binding named STORE (recommended) or a KV namespace named GOLDPULSE_KV to wrangler.toml."
  );
}

/** Thin promise-based client over the SnapshotStore DO. */
export class DurableStorageAdapter {
  private stub: DurableObjectStub;
  constructor(ns: DurableObjectNamespace) {
    this.stub = ns.get(ns.idFromName("global"));
  }

  private async call(path: string, init?: RequestInit): Promise<Response> {
    return this.stub.fetch(`https://do.internal/${path}`, init);
  }

  async readState(): Promise<CollectorState | null> {
    const res = await this.call("state");
    if (!res.ok) return null;
    const txt = await res.text();
    return txt === "null" ? null : (JSON.parse(txt) as CollectorState);
  }

  async writeState(state: CollectorState): Promise<void> {
    await this.call("write", {
      method: "POST",
      body: JSON.stringify({ snapshot: { meta: { generated_at: "state-only" } }, state }),
    });
  }

  async writeSnapshot(snapshot: Snapshot, state: CollectorState): Promise<void> {
    const res = await this.call("write", {
      method: "POST",
      body: JSON.stringify({ snapshot, state }),
    });
    if (!res.ok) throw new Error(`DO write failed: ${res.status}`);
  }

  async readSnapshot(): Promise<Snapshot | null> {
    const res = await this.call("snapshot");
    if (res.status === 503) return null;
    if (res.status === 304) return null;
    if (!res.ok) return null;
    return (await res.json()) as Snapshot;
  }

  async acquireLock(cycleId: string, ttlMs: number): Promise<boolean> {
    const res = await this.call("lock", {
      method: "POST",
      body: JSON.stringify({ holder: cycleId, ttlMs }),
    });
    if (res.ok) return true;
    if (res.status === 409) return false;
    return false;
  }

  async releaseLock(cycleId: string): Promise<void> {
    await this.call("unlock", { method: "POST", body: JSON.stringify({ holder: cycleId }) }).catch(() => {});
  }
}
