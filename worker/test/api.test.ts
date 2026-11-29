/**
 * Public API contract: conditional requests (304), CORS, and the admin
 * surface staying closed unless a token is configured. The 304 path matters
 * for the free plan: a poll that returns "not modified" costs no body.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { handleApi } from "../src/api/routes.ts";
import { buildSnapshot } from "../src/snapshot/build.ts";
import { defaultState } from "../src/storage/types.ts";
import type { Snapshot } from "../../../shared/src/types.ts";
import type { WorkerEnv } from "../src/storage/index.ts";

const NOW = Date.parse("2026-11-29T10:00:00Z");
const ORIGIN = "https://narimankhaleghi.github.io";

function makeSnapshot(): Snapshot {
  return buildSnapshot({
    state: defaultState(),
    nowMs: NOW,
    updateIntervalSec: 60,
    freshnessSec: 180,
    cycleId: "test",
    cycleDurationMs: 500,
    storageBackend: "durable_object",
  }).snapshot;
}

/** Minimal stand-in for the SnapshotStore DO namespace. */
function fakeStore(snapshot: Snapshot | null, onCall?: () => void): DurableObjectNamespace {
  const stub = {
    async fetch(input: RequestInfo | URL): Promise<Response> {
      onCall?.();
      const path = new URL(String(input)).pathname.replace(/^\//, "");
      if (path !== "snapshot") return new Response("{}", { status: 200 });
      if (!snapshot) return new Response(null, { status: 503 });
      return new Response(JSON.stringify(snapshot), { headers: { "content-type": "application/json" } });
    },
  };
  return { idFromName: () => "global", get: () => stub } as unknown as DurableObjectNamespace;
}

const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;

function env(snapshot: Snapshot | null, extra: Partial<WorkerEnv> = {}): WorkerEnv {
  return { STORE: fakeStore(snapshot), ALLOWED_ORIGINS: ORIGIN, ...extra };
}

let cacheEntry: Response | undefined;
let cachePuts = 0;
let cacheDeletes = 0;

beforeEach(() => {
  cacheEntry = undefined;
  cachePuts = 0;
  cacheDeletes = 0;
  // Workers' Cache API is not present in the test runtime.
  (globalThis as unknown as { caches: unknown }).caches = {
    default: {
      match: async () => cacheEntry,
      put: async () => {
        cachePuts++;
      },
      delete: async () => {
        cacheDeletes++;
        return true;
      },
    },
  };
});

describe("public API", () => {
  it("serves the snapshot with a strong etag and CORS", async () => {
    const snap = makeSnapshot();
    const res = await handleApi(
      new Request("https://api.test/api/snapshot", { headers: { origin: ORIGIN } }),
      env(snap),
      ctx
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toBe(`"${snap.meta.generated_at}"`);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const body = (await res.json()) as Snapshot;
    expect(body.meta.generated_at).toBe(snap.meta.generated_at);
    expect(body.meta.server_time).toBeTruthy();
  });

  it("answers 304 with no body when If-None-Match matches", async () => {
    const snap = makeSnapshot();
    const res = await handleApi(
      new Request("https://api.test/api/snapshot", {
        headers: { origin: ORIGIN, "if-none-match": `"${snap.meta.generated_at}"` },
      }),
      env(snap),
      ctx
    );
    expect(res.status).toBe(304);
    expect(await res.text()).toBe("");
    expect(res.headers.get("etag")).toBe(`"${snap.meta.generated_at}"`);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
  });

  it("accepts a weak validator and ignores a stale one", async () => {
    const snap = makeSnapshot();
    const weak = await handleApi(
      new Request("https://api.test/api/snapshot", {
        headers: { "if-none-match": `W/"${snap.meta.generated_at}"` },
      }),
      env(snap),
      ctx
    );
    expect(weak.status).toBe(304);

    const stale = await handleApi(
      new Request("https://api.test/api/snapshot", { headers: { "if-none-match": '"2020-01-01T00:00:00.000Z"' } }),
      env(snap),
      ctx
    );
    expect(stale.status).toBe(200);
  });

  it("returns 503 before the first cycle has published", async () => {
    const res = await handleApi(new Request("https://api.test/api/snapshot"), env(null), ctx);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe("NO_SNAPSHOT_YET");
  });

  it("keeps the admin surface closed when no token is configured", async () => {
    const res = await handleApi(
      new Request("https://api.test/api/admin/state", { headers: { authorization: "Bearer anything" } }),
      env(makeSnapshot()),
      ctx
    );
    expect(res.status).toBe(403);
  });

  it("rejects a wrong admin token even when one is configured", async () => {
    const res = await handleApi(
      new Request("https://api.test/api/admin/trigger", {
        method: "POST",
        headers: { authorization: "Bearer wrong" },
      }),
      env(makeSnapshot(), { ADMIN_TOKEN: "correct-token" }),
      ctx
    );
    expect(res.status).toBe(403);
  });

  it("returns 404 for unknown paths", async () => {
    const res = await handleApi(new Request("https://api.test/api/nope"), env(makeSnapshot()), ctx);
    expect(res.status).toBe(404);
  });

  it("serves a valid cache entry without touching storage", async () => {
    const snap = makeSnapshot();
    cacheEntry = new Response(JSON.stringify(snap), { status: 200, headers: { "content-type": "application/json" } });
    let storageCalls = 0;
    const res = await handleApi(
      new Request("https://api.test/api/snapshot"),
      { STORE: fakeStore(snap, () => storageCalls++), ALLOWED_ORIGINS: ORIGIN },
      ctx
    );
    expect(res.status).toBe(200);
    expect(storageCalls).toBe(0);
    expect(cacheDeletes).toBe(0);
  });

  it("discards an empty 304 stored in the cache instead of failing", async () => {
    const snap = makeSnapshot();
    // Reproduces the production bug: an empty 304 entry poisoned the cache key.
    cacheEntry = new Response(null, { status: 304, headers: { etag: `"${snap.meta.generated_at}"` } });
    const res = await handleApi(new Request("https://api.test/api/snapshot"), env(snap), ctx);
    expect(res.status).toBe(200);
    expect(cacheDeletes).toBe(1);
    expect(((await res.json()) as Snapshot).meta.generated_at).toBe(snap.meta.generated_at);
  });

  it("never stores the 304 response itself", async () => {
    const snap = makeSnapshot();
    const res = await handleApi(
      new Request("https://api.test/api/snapshot", {
        headers: { "if-none-match": `"${snap.meta.generated_at}"` },
      }),
      env(snap),
      ctx
    );
    expect(res.status).toBe(304);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(cachePuts).toBe(0);
  });
});
