/**
 * Durable Object store (primary storage backend on the free plan).
 * - keeps the latest snapshot + collector state in memory and SQLite
 * - provides a cycle lock (Durable Objects serialize requests, so a simple
 *   row + expiry is race-free within the single "global" DO instance)
 */
import type { CollectorState, Snapshot } from "../../../shared/src/types.ts";

export class SnapshotStore {
  private snapshot: Snapshot | null = null;
  private state: CollectorState | null = null;

  constructor(private ctx: DurableObjectState, private _env: unknown) {
    void this._env;
    void this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS store (k TEXT PRIMARY KEY, v TEXT NOT NULL)"
      );
      this.ctx.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS lock (holder TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)"
      );
    });
  }

  private sqlGet(key: string): string | null {
    const rows = this.ctx.storage.sql.exec("SELECT v FROM store WHERE k = ?", key).toArray();
    return rows.length ? (rows[0].v as string) : null;
  }

  private sqlSet(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      "INSERT INTO store (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
      key,
      value
    );
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/+/, "");
    try {
      if (request.method === "GET" && path === "snapshot") {
        if (!this.snapshot) {
          const raw = this.sqlGet("snapshot");
          if (raw) this.snapshot = JSON.parse(raw) as Snapshot;
        }
        if (!this.snapshot) {
          return new Response(JSON.stringify({ error: "NO_SNAPSHOT_YET" }), {
            status: 503,
            headers: { "content-type": "application/json", "retry-after": "15" },
          });
        }
        const etag = this.snapshot.meta.generated_at;
        if (request.headers.get("if-none-match") === etag) {
          return new Response(null, { status: 304, headers: { etag } });
        }
        return new Response(JSON.stringify(this.snapshot), {
          headers: { "content-type": "application/json", etag, "x-snapshot-cycle": etag },
        });
      }

      if (request.method === "GET" && path === "state") {
        if (!this.state) {
          const raw = this.sqlGet("state");
          if (raw) this.state = JSON.parse(raw) as CollectorState;
        }
        return new Response(JSON.stringify(this.state ?? null), {
          headers: { "content-type": "application/json" },
        });
      }

      if (request.method === "POST" && path === "write") {
        const body = (await request.json()) as { snapshot?: Snapshot; state?: CollectorState };
        if (body.snapshot) {
          this.snapshot = body.snapshot;
          this.sqlSet("snapshot", JSON.stringify(body.snapshot));
        }
        if (body.state) {
          this.state = body.state;
          this.sqlSet("state", JSON.stringify(body.state));
        }
        return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
      }

      if (request.method === "POST" && path === "lock") {
        const { holder, ttlMs } = (await request.json()) as { holder: string; ttlMs: number };
        const now = Date.now();
        this.ctx.storage.sql.exec("DELETE FROM lock WHERE expires_at <= ?", now);
        const rows = this.ctx.storage.sql
          .exec("SELECT holder, expires_at FROM lock")
          .toArray() as Array<{ holder: string; expires_at: number }>;
        if (rows.length > 0) {
          return new Response(
            JSON.stringify({ acquired: false, holder: rows[0].holder, holder_age_ms: now - rows[0].expires_at }),
            { status: 409, headers: { "content-type": "application/json" } }
          );
        }
        this.ctx.storage.sql.exec("INSERT INTO lock (holder, expires_at) VALUES (?, ?)", holder, now + ttlMs);
        return new Response(JSON.stringify({ acquired: true }), { headers: { "content-type": "application/json" } });
      }

      if (request.method === "POST" && path === "unlock") {
        const { holder } = (await request.json()) as { holder: string };
        this.ctx.storage.sql.exec("DELETE FROM lock WHERE holder = ?", holder);
        return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
      }

      return new Response(JSON.stringify({ error: "NOT_FOUND" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      });
    } catch (e) {
      return new Response(
        JSON.stringify({ error: "DO_INTERNAL", message: String((e as Error).message).slice(0, 160) }),
        { status: 500, headers: { "content-type": "application/json" } }
      );
    }
  }
}
