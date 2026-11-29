/**
 * Collector: orchestrates one acquisition cycle over the planned sources.
 * - independent per-source failure (never aborts the cycle)
 * - global subrequest attempt budget
 * - circuit breaker with half-open probing
 * - bounded concurrency pool (Cloudflare free plan: max 6 open connections)
 */
import type { SourceError, SourceHealth } from "../../../shared/src/types.ts";
import type { CollectorState } from "../../../shared/src/types.ts";
import type { SourceDef, ParsedPrice } from "../sources/types.ts";
import { fetchWithPolicy } from "./runner.ts";
import { normalizeQuote, ValidationError } from "../normalizers/normalize.ts";
import { ParseError } from "../parsers/common.ts";

export interface CollectedQuote {
  key: string;
  quote: NormalizedQuoteLike;
  parsed: ParsedPrice;
  defId: string;
}

type NormalizedQuoteLike = import("../../../shared/src/types.ts").NormalizedQuote;

export interface CycleResult {
  quotes: CollectedQuote[];
  healths: Map<string, SourceHealth>;
  attempts: number;
  successes: number;
  failures: number;
  skipped: Array<{ source_id: string; reason: string }>;
}

export interface CollectorOpts {
  concurrency: number;
  breakerThreshold: number;
  breakerCooldownMs: number;
  /** callback to persist attempt times immediately (used for throttled state) */
  onAttempt?: (sourceId: string, atMs: number) => void;
}

interface HealthUpdate {
  ok?: boolean;
  error?: SourceError;
  latency?: number;
  skipped?: boolean;
}

function emptyHealth(sourceId: string): SourceHealth {
  return { source_id: sourceId, status: "failed", consecutive_failures: 0 };
}

/**
 * Health must carry across cycles. Seeding from the persisted state is what
 * makes the circuit breaker meaningful: without it every cycle starts at
 * consecutive_failures = 0 and a permanently broken source is retried forever.
 */
function seedHealth(state: CollectorState, sourceId: string): SourceHealth {
  const prev = state.health[sourceId];
  return prev ? { ...prev } : emptyHealth(sourceId);
}

export async function runCollection(
  defs: SourceDef[],
  state: CollectorState,
  opts: CollectorOpts,
  attemptBudget: number
): Promise<CycleResult> {
  const now = Date.now();
  const quotes: CollectedQuote[] = [];
  const healths = new Map<string, SourceHealth>();
  const skipped: Array<{ source_id: string; reason: string }> = [];
  let attempts = 0;
  let successes = 0;
  let failures = 0;
  let budgetLeft = attemptBudget;

  const applyHealth = (id: string, u: HealthUpdate) => {
    const h = healths.get(id) ?? seedHealth(state, id);
    if (u.skipped) {
      h.status = "skipped";
    } else if (u.ok) {
      h.status = "ok";
      h.last_success_at = new Date().toISOString();
      h.latency_ms = u.latency;
      h.last_error = undefined;
      h.consecutive_failures = 0;
      successes++;
      const b = state.breaker[id];
      if (b) delete state.breaker[id];
    } else if (u.error) {
      h.last_failure_at = u.error.timestamp;
      h.last_error = u.error;
      h.latency_ms = u.latency;
      h.consecutive_failures += 1;
      failures++;
      // 1 failure = failed; repeated failures = degraded; threshold opens the breaker.
      h.status = h.consecutive_failures >= 2 ? "degraded" : "failed";
      if (h.consecutive_failures >= opts.breakerThreshold) {
        h.status = "failed";
        state.breaker[id] = {
          open_until: Date.now() + opts.breakerCooldownMs,
          consecutive_failures: h.consecutive_failures,
          half_open: false,
        };
      }
    }
    healths.set(id, h);
  };

  const tasks: Array<{ def: SourceDef }> = [];
  for (const def of defs) {
    if (!def.enabled) {
      applyHealth(def.source_id, { skipped: true });
      healths.get(def.source_id)!.status = "disabled";
      skipped.push({ source_id: def.source_id, reason: "disabled in registry" });
      continue;
    }
    const b = state.breaker[def.source_id];
    if (b && b.open_until > now) {
      applyHealth(def.source_id, { skipped: true });
      healths.get(def.source_id)!.status = "degraded";
      skipped.push({ source_id: def.source_id, reason: `circuit open until ${new Date(b.open_until).toISOString()}` });
      continue;
    }
    if (b && b.open_until <= now) {
      // half-open: allow a single probe this cycle
      b.half_open = true;
    }
    if (def.attempts > budgetLeft) {
      applyHealth(def.source_id, { skipped: true });
      skipped.push({ source_id: def.source_id, reason: "attempt budget exhausted" });
      continue;
    }
    budgetLeft -= def.attempts;
    tasks.push({ def });
  }

  const worker = async ({ def }: { def: SourceDef }) => {
    opts.onAttempt?.(def.source_id, Date.now());
    const started = Date.now();
    const res = await fetchWithPolicy({
      url: def.request.url,
      headers: def.request.headers,
      method: def.request.method,
      body: def.request.body,
      timeout_ms: def.timeout_ms,
      max_bytes: def.max_bytes,
      attempts: def.attempts,
    });
    attempts += res.attempts_used;
    if (!res.ok || res.body === undefined) {
      applyHealth(def.source_id, { ok: false, error: res.error, latency: res.latency_ms });
      return;
    }
    try {
      const parsed = def.parse(res.body);
      for (const p of parsed.quotes) {
        const key = p.key ?? def.source_id;
        const q = normalizeQuote(def, key, p, Date.now(), res.latency_ms);
        quotes.push({ key, quote: q, parsed: p, defId: def.source_id });
      }
      applyHealth(def.source_id, { ok: true, latency: res.latency_ms });
    } catch (e) {
      const err = e as ParseError | ValidationError | Error;
      const code = (err as ParseError).code ?? (err as ValidationError).code ?? "PARSE_FAILED";
      applyHealth(def.source_id, {
        ok: false,
        latency: res.latency_ms,
        error: {
          code,
          message: String(err.message ?? err).slice(0, 200),
          timestamp: new Date().toISOString(),
          attempts: res.attempts_used,
          duration_ms: Date.now() - started,
        },
      });
    }
  };

  // bounded concurrency pool
  let idx = 0;
  const runners = Array.from({ length: Math.min(opts.concurrency, tasks.length) }, async () => {
    while (idx < tasks.length) {
      const t = tasks[idx++];
      await worker(t);
    }
  });
  await Promise.all(runners);

  return { quotes, healths, attempts, successes, failures, skipped };
}
