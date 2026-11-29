/**
 * Public API routes. The public surface exposes ONLY the pre-computed
 * snapshot - user traffic never reaches upstream sources.
 *
 *  GET  /                     info
 *  GET  /api/health           liveness (no storage)
 *  GET  /api/config           app metadata
 *  GET  /api/snapshot         the public data document (cached)
 *  POST /api/admin/trigger    force one collection cycle (admin token)
 *  GET  /api/admin/state      collector state (admin token)
 */
import { APP_CONFIG } from "../../../shared/src/constants.ts";
import type { WorkerEnv } from "../storage/index.ts";
import { getStorage } from "../storage/index.ts";
import { loadConfig } from "../config.ts";
import { withCors } from "./cors.ts";
import { runCycle } from "../cron/cycle.ts";

const JSON_HDR = { "content-type": "application/json; charset=utf-8" };

function json(status: number, body: unknown, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HDR, ...extraHeaders } });
}

/**
 * Snapshot responses must carry the CURRENT server time (not the time the
 * snapshot was generated), otherwise a client that receives a 60s-old cron
 * snapshot computes a bogus clock skew and shows "delayed" forever.
 */
function snapshotBody(snapshot: unknown): string {
  const snap = snapshot as { meta?: Record<string, unknown> };
  return JSON.stringify({
    ...snap,
    meta: { ...(snap.meta ?? {}), server_time: new Date().toISOString() },
  });
}

const SNAPSHOT_CACHE_CONTROL = "public, max-age=10, stale-while-revalidate=50";

/** ETags are compared verbatim; weak validators are accepted for tolerance. */
function etagMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  return header
    .split(",")
    .map((v) => v.trim().replace(/^W\//, ""))
    .some((v) => v === etag);
}

function notModified(etag: string, origin: string | null, allowed?: string): Response {
  return withCors(
    new Response(null, {
      status: 304,
      // `no-store`: an empty 304 must never be stored as the snapshot object.
      headers: { etag, "cache-control": "no-store" },
    }),
    origin,
    allowed
  );
}

/**
 * The Cache API can end up holding an empty 304 (or a truncated entry).
 * Only a 200 carrying a JSON object is a usable snapshot.
 */
async function readCachedSnapshot(res: Response | undefined): Promise<Record<string, unknown> | null> {
  if (!res || res.status !== 200) return null;
  try {
    const text = await res.text();
    if (!text) return null;
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function isAdmin(request: Request, env: WorkerEnv): boolean {
  if (!env.ADMIN_TOKEN) return false; // admin surface disabled unless a token is set
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : request.headers.get("x-admin-token") ?? "";
  return token.length > 0 && timingSafeEqual(token, env.ADMIN_TOKEN);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function handleApi(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const origin = request.headers.get("origin");

  if (request.method === "OPTIONS") {
    const preflight = new Response(null, { status: 204 });
    return withCors(preflight, origin, env.ALLOWED_ORIGINS);
  }

  try {
    if (path === "/" && request.method === "GET") {
      return json(200, {
        app: APP_CONFIG.appName,
        app_fa: APP_CONFIG.appNameFa,
        description: "Snapshot API for Iranian online gold market monitoring.",
        endpoints: ["/api/health", "/api/config", "/api/snapshot"],
        admin: ["/api/admin/trigger", "/api/admin/state"],
        snapshot_version: APP_CONFIG.snapshotVersion,
      });
    }

    if (path === "/api/health" && request.method === "GET") {
      return json(200, { ok: true, app: APP_CONFIG.appName, ts: new Date().toISOString() });
    }

    if (path === "/api/config" && request.method === "GET") {
      const cfg = loadConfig(env);
      return json(200, {
        ...APP_CONFIG,
        updateIntervalSec: cfg.updateIntervalSec,
        freshnessSec: cfg.freshnessSec,
        cors_configured: Boolean(env.ALLOWED_ORIGINS),
        admin_enabled: Boolean(env.ADMIN_TOKEN),
      });
    }

    if (path === "/api/snapshot" && request.method === "GET") {
      const inm = request.headers.get("if-none-match");
      const cache = caches.default;
      const cached = await cache.match(request);
      const cachedSnap = await readCachedSnapshot(cached);
      if (cachedSnap) {
        const generatedAt = String((cachedSnap.meta as { generated_at?: string } | undefined)?.generated_at ?? "");
        const etag = `"${generatedAt}"`;
        if (etagMatches(inm, etag)) return notModified(etag, origin, env.ALLOWED_ORIGINS);
        return withCors(
          new Response(snapshotBody(cachedSnap), {
            headers: { ...JSON_HDR, "cache-control": SNAPSHOT_CACHE_CONTROL, etag },
          }),
          origin,
          env.ALLOWED_ORIGINS
        );
      }
      // Poisoned or unusable entry: drop it and serve from storage instead.
      if (cached) await cache.delete(request).catch(() => {});

      const store = getStorage(env);
      const snapshot = await store.readSnapshot();
      if (!snapshot) {
        return json(503, { error: "NO_SNAPSHOT_YET", hint: "the first cron cycle has not published a snapshot yet" }, { "retry-after": "20" });
      }
      const etag = `"${snapshot.meta.generated_at}"`;
      if (etagMatches(inm, etag)) return notModified(etag, origin, env.ALLOWED_ORIGINS);
      const res = new Response(snapshotBody(snapshot), {
        headers: { ...JSON_HDR, "cache-control": SNAPSHOT_CACHE_CONTROL, etag },
      });
      ctx.waitUntil(cache.put(request, res.clone()).catch(() => {}));
      return withCors(res, origin, env.ALLOWED_ORIGINS);
    }

    if (path === "/api/admin/trigger" && request.method === "POST") {
      if (!isAdmin(request, env)) return json(403, { error: "ADMIN_DISABLED_OR_FORBIDDEN" });
      ctx.waitUntil(
        runCycle(env).catch((e) => console.error("admin trigger cycle failed:", String(e)))
      );
      return json(202, { started: true });
    }

    if (path === "/api/admin/state" && request.method === "GET") {
      if (!isAdmin(request, env)) return json(403, { error: "ADMIN_DISABLED_OR_FORBIDDEN" });
      const store = getStorage(env);
      const state = await store.readState();
      return json(200, { state });
    }

    return json(404, { error: "NOT_FOUND", path });
  } catch (e) {
    // Storage misconfigurations and unexpected errors must not leak internals.
    return json(500, { error: "INTERNAL", message: String((e as Error).message).slice(0, 140) });
  }
}
