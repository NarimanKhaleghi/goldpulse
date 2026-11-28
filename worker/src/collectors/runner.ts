/**
 * Fetch runner: hard timeouts, response size caps, retry with exponential
 * backoff + jitter, and a documented no-retry policy for permanent errors.
 * Pure I/O layer - breaker/scheduling decisions live in the collector.
 */
import type { SourceError } from "../../../shared/src/types.ts";

export interface FetchPolicy {
  url: string;
  headers?: Record<string, string>;
  method?: "GET" | "POST";
  body?: string;
  timeout_ms: number;
  max_bytes: number;
  attempts: number;
  backoff_base_ms?: number;
}

export interface FetchResult {
  ok: boolean;
  body?: string;
  error?: SourceError;
  latency_ms: number;
  attempts_used: number;
}

const DEFAULT_BACKOFF = 400;

class TimeoutError extends Error {}
class TooLargeError extends Error {}

function classifyStatus(status: number): { code: string; retryable: boolean } {
  if (status === 429) return { code: "RATE_LIMITED", retryable: true };
  if (status === 403) return { code: "HTTP_403_FORBIDDEN", retryable: false };
  if (status === 404) return { code: "HTTP_404_NOT_FOUND", retryable: false };
  if (status >= 500) return { code: `HTTP_${status}`, retryable: true };
  return { code: `HTTP_${status}`, retryable: false };
}

function backoffMs(base: number, attemptIndex: number, jitterMaxMs = 250): number {
  const jitter = Math.floor(Math.random() * jitterMaxMs);
  return base * 2 ** attemptIndex + jitter;
}

async function once(policy: FetchPolicy): Promise<{ body?: string; status?: number; err?: SourceError; latency: number }> {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new TimeoutError("fetch timeout")), policy.timeout_ms);
  try {
    const res = await fetch(policy.url, {
      method: policy.method ?? "GET",
      headers: policy.headers,
      body: policy.body,
      signal: ctrl.signal,
      redirect: "follow",
    });
    const lenHeader = res.headers.get("content-length");
    if (lenHeader && Number(lenHeader) > policy.max_bytes) {
      return { status: res.status, err: { code: "RESPONSE_TOO_LARGE", message: `content-length ${lenHeader} > cap ${policy.max_bytes}`, timestamp: new Date().toISOString(), attempts: 1, duration_ms: Date.now() - t0 }, latency: Date.now() - t0 };
    }
    if (res.status !== 200) {
      await res.body?.cancel().catch(() => {});
      const cls = classifyStatus(res.status);
      return { status: res.status, err: { code: cls.code, message: `HTTP ${res.status}`, timestamp: new Date().toISOString(), attempts: 1, duration_ms: Date.now() - t0 }, latency: Date.now() - t0 };
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > policy.max_bytes) {
      return { status: res.status, err: { code: "RESPONSE_TOO_LARGE", message: `body ${buf.byteLength}B > cap ${policy.max_bytes}B`, timestamp: new Date().toISOString(), attempts: 1, duration_ms: Date.now() - t0 }, latency: Date.now() - t0 };
    }
    return { body: new TextDecoder("utf-8").decode(buf), status: res.status, latency: Date.now() - t0 };
  } catch (e) {
    const isTimeout = e instanceof TimeoutError || String((e as Error)?.name ?? "").includes("Timeout") || String((e as Error)?.message ?? "").includes("abort");
    return {
      err: {
        code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        message: (e as Error).message.slice(0, 160),
        timestamp: new Date().toISOString(),
        attempts: 1,
        duration_ms: Date.now() - t0,
      },
      latency: Date.now() - t0,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Run one source fetch honoring attempts/backoff. Never throws. */
export async function fetchWithPolicy(policy: FetchPolicy): Promise<FetchResult> {
  const t0 = Date.now();
  const attempts = Math.max(1, policy.attempts);
  const base = policy.backoff_base_ms ?? DEFAULT_BACKOFF;
  let lastErr: SourceError = {
    code: "UNKNOWN",
    message: "no attempt recorded",
    timestamp: new Date().toISOString(),
    attempts: 0,
    duration_ms: 0,
  };
  for (let i = 0; i < attempts; i++) {
    const r = await once(policy);
    if (r.body !== undefined) {
      return { ok: true, body: r.body, latency_ms: Date.now() - t0, attempts_used: i + 1 };
    }
    if (r.err) lastErr = r.err;
    lastErr.attempts = i + 1;
    const retryable = lastErr.code === "TIMEOUT" || lastErr.code === "NETWORK_ERROR" ||
      lastErr.code === "RATE_LIMITED" || /^HTTP_5/.test(lastErr.code) || lastErr.code === "RESPONSE_TOO_LARGE";
    if (!retryable || i === attempts - 1) break;
    await new Promise((res) => setTimeout(res, backoffMs(base, i)));
  }
  return { ok: false, error: lastErr, latency_ms: Date.now() - t0, attempts_used: attempts };
}

export { TimeoutError, TooLargeError };
