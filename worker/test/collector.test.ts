/**
 * Collector resilience: health must accumulate across cycles, repeated
 * failures must degrade a source, and the circuit breaker must stop retrying
 * a dead origin until its cooldown expires.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { runCollection } from "../src/collectors/collector.ts";
import { mergeHealth, defaultState } from "../src/cron/scheduler.ts";
import { getSource } from "../src/sources/registry.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = (name: string) => readFileSync(join(HERE, "fixtures", name), "utf-8");

const base = getSource("bybit")!;
const def = { ...base, attempts: 1 };
const opts = { concurrency: 1, breakerThreshold: 3, breakerCooldownMs: 120_000 };

function cycle(state: ReturnType<typeof defaultState>) {
  return runCollection([def], state, opts, 38);
}

describe("collector health + circuit breaker", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("accumulates consecutive failures across cycles and opens the breaker", async () => {
    const state = defaultState();
    fetchMock.mockRejectedValue(new Error("network down"));

    const r1 = await cycle(state);
    mergeHealth(state, r1.healths);
    expect(state.health.bybit.consecutive_failures).toBe(1);
    expect(state.health.bybit.status).toBe("failed");

    const r2 = await cycle(state);
    mergeHealth(state, r2.healths);
    expect(state.health.bybit.consecutive_failures).toBe(2);
    expect(state.health.bybit.status).toBe("degraded");

    const r3 = await cycle(state);
    mergeHealth(state, r3.healths);
    expect(state.health.bybit.consecutive_failures).toBe(3);
    expect(state.health.bybit.status).toBe("failed");
    expect(state.breaker.bybit).toBeDefined();
    expect(state.breaker.bybit.open_until).toBeGreaterThan(Date.now());

    const callsBeforeSkip = fetchMock.mock.calls.length;
    const r4 = await cycle(state);
    mergeHealth(state, r4.healths);
    expect(fetchMock.mock.calls.length).toBe(callsBeforeSkip);
    expect(r4.skipped.some((s) => s.reason.includes("circuit open"))).toBe(true);
    expect(state.health.bybit.consecutive_failures).toBe(3);
  });

  it("a successful half-open probe closes the breaker and resets health", async () => {
    const state = defaultState();
    fetchMock.mockRejectedValue(new Error("network down"));
    for (let i = 0; i < 3; i++) {
      const r = await cycle(state);
      mergeHealth(state, r.healths);
    }
    expect(state.breaker.bybit).toBeDefined();

    // simulate cooldown elapsed
    state.breaker.bybit.open_until = Date.now() - 1;
    fetchMock.mockResolvedValue(new Response(FIX("bybit.json"), { status: 200 }));

    const r = await cycle(state);
    mergeHealth(state, r.healths);
    expect(state.health.bybit.status).toBe("ok");
    expect(state.health.bybit.consecutive_failures).toBe(0);
    expect(state.breaker.bybit).toBeUndefined();
    expect(r.quotes.length).toBeGreaterThan(0);
  });
});
