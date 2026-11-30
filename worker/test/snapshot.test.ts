/**
 * Snapshot builder tests: correct aggregation, purity conversion in the
 * comparison view, exclusion transparency, change tracking and the
 * theoretical global price.
 */
import { describe, it, expect } from "vitest";
import { buildSnapshot } from "../src/snapshot/build.ts";
import { defaultState } from "../src/storage/types.ts";
import type { CollectorState, NormalizedQuote } from "../../../shared/src/types.ts";

const NOW = Date.parse("2026-11-28T10:00:00Z");
const AGE = (s: number) => new Date(NOW - s * 1000).toISOString();

function q(partial: Partial<NormalizedQuote> & { source_id: string; kind: NormalizedQuote["kind"] }): NormalizedQuote {
  return {
    fetched_at: AGE(5),
    validated_at: AGE(5),
    latency_ms: 120,
    status: "ok",
    raw_price: "0",
    raw_currency: "IRT",
    raw_unit: "gram",
    in_average: true,
    ...partial,
  };
}

function stateWith(quotes: NormalizedQuote[], overrides: Partial<CollectorState> = {}): CollectorState {
  const s = defaultState();
  for (const quote of quotes) s.quotes[quote.source_id] = quote;
  return { ...s, ...overrides };
}

describe("buildSnapshot", () => {
  it("aggregates 18k platforms and excludes reference rows from averages", () => {
    const state = stateWith([
      q({ source_id: "hamrahgold", kind: "platform_gold", rial_per_gram: "2604200000", raw_price: "260420000" }),
      q({ source_id: "azki", kind: "platform_gold", rial_per_gram: "2590900000", raw_price: "25909000" }),
      q({ source_id: "gerami", kind: "platform_gold", rial_per_gram: "2600512100", raw_price: "26005121" }),
      q({ source_id: "tgju-geram18", kind: "gold_ref", rial_per_gram: "2579780000", raw_price: "257978000" }),
    ]);
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    expect(snapshot.gold18.valid_count).toBe(3);
    const expectedAvg = (2604200000 + 2590900000 + 2600512100) / 3;
    expect(Math.abs(Number(snapshot.gold18.avg_rial_per_gram) - expectedAvg)).toBeLessThan(0.01);
    const refRow = snapshot.platforms.find((p) => p.source_id === "tgju-geram18");
    expect(refRow?.in_average).toBe(false);
    expect(refRow?.excluded_reason).toContain("reference");
  });

  it("converts 24k digital gold into the 18k-equivalent comparison average", () => {
    const state = stateWith([
      q({ source_id: "hamrahgold", kind: "platform_gold", rial_per_gram: "2600000000", raw_price: "260000000" }),
      q({ source_id: "wallex-xauttmn", kind: "digital_gold", rial_per_gram: "3456848271.0588805", raw_price: "1075200000" }),
    ]);
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    // 18k-equivalent: 2600000000 and 3456848271.0588805 * 0.75 = 2592636203.2941604
    const exp1 = 2600000000;
    const exp2 = 3456848271.0588805 * 0.75;
    const avg = Number(snapshot.comparison18.avg_rial_per_gram);
    expect(Math.abs(avg - (exp1 + exp2) / 2)).toBeLessThan(0.02);
    expect(snapshot.comparison18.valid_count).toBe(2);
    expect(snapshot.gold24.valid_count).toBe(1);
  });

  it("drops stale quotes from averages and marks them stale", () => {
    const state = stateWith([
      q({ source_id: "a", kind: "platform_gold", rial_per_gram: "2600000000", raw_price: "260000000", fetched_at: AGE(60) }),
      q({ source_id: "b", kind: "platform_gold", rial_per_gram: "2610000000", raw_price: "261000000", fetched_at: AGE(400) }),
    ]);
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    expect(snapshot.gold18.valid_count).toBe(1);
    const staleRow = snapshot.platforms.find((p) => p.source_id === "b");
    expect(staleRow?.status).toBe("stale");
    expect(staleRow?.excluded_reason).toContain("stale");
    expect(snapshot.gold18.excluded.some((e) => e.source_id === "b")).toBe(true);
  });

  it("keeps a slow source fresh within its own interval (taline 300s)", () => {
    // Taline publishes every 300s; a flat 180s window would drop its 24k quote
    // for two minutes of every cycle and flip gold24 between 2 and 1 sources.
    const state = stateWith([
      q({ source_id: "tgju-geram24", kind: "gold_ref", purity: 24, rial_per_gram: "354134000", fetched_at: AGE(100) }),
      q({ source_id: "taline-geram24", kind: "gold_ref", purity: 24, rial_per_gram: "353540000", fetched_at: AGE(250) }),
    ]);
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    expect(snapshot.gold24.valid_count).toBe(2);
    expect(snapshot.gold24.excluded).toEqual([]);
    expect(snapshot.platforms.find((p) => p.source_id === "taline-geram24")?.status).toBe("ok");
  });

  it("computes the theoretical 18k price from XAUT and USDT averages", () => {
    const state = stateWith([
      q({ source_id: "bybit", kind: "global_xaut", usdt_per_ozt: "3650.5", raw_price: "3650.5", raw_currency: "USDT", raw_unit: "ozt" }),
      q({ source_id: "okx", kind: "global_xaut", usdt_per_ozt: "3652.3", raw_price: "3652.3", raw_currency: "USDT", raw_unit: "ozt" }),
      q({ source_id: "wallex-usdttmn", kind: "usdt", irr_per_usdt: "2940000", raw_price: "294000" }),
      q({ source_id: "hamrahgold", kind: "platform_gold", rial_per_gram: "2600000000", raw_price: "260000000" }),
    ]);
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    // avg xaut = 3651.4 ; usdt = 2,940,000
    // g24 = 3651.4/31.1034768*2940000 ; g18 = *0.75
    const g24 = (3651.4 / 31.1034768) * 2940000;
    const g18 = g24 * 0.75;
    expect(Math.abs(Number(snapshot.theoretical.gold18_irr_per_gram) - g18)).toBeLessThan(1);
    // domestic avg = 2.6e9 ; diff pct
    const expectedPct = ((2600000000 - g18) / g18) * 100;
    expect(Math.abs(Number(snapshot.theoretical.domestic_minus_global_pct) - expectedPct)).toBeLessThan(0.05);
    expect(snapshot.theoretical.note).toContain("نظری");
  });

  it("reports a warning when the sample is small", () => {
    const state = stateWith([q({ source_id: "a", kind: "platform_gold", rial_per_gram: "2600000000", raw_price: "260000000" })]);
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    expect(snapshot.gold18.warning).toBeTruthy();
    expect(snapshot.usdt.warning).toBeTruthy();
  });

  it("tracks change vs previous published price", () => {
    const state = stateWith(
      [q({ source_id: "a", kind: "platform_gold", rial_per_gram: "2652000000", raw_price: "265200000" })],
      { prev_prices: { a: { price: "2600000000", at: AGE(120) } } }
    );
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    const row = snapshot.platforms[0];
    expect(row.change_pct_vs_prev).toBe("2.00");
  });

  it("includes every registry source with health in the sources list", () => {
    const state = stateWith([]);
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    expect(snapshot.sources.length).toBeGreaterThanOrEqual(14);
    for (const s of snapshot.sources) expect(s.health).toBeTruthy();
    const disabled = snapshot.sources.find((s) => !s.enabled);
    expect(disabled).toBeTruthy();
    expect(disabled!.health.status).toBe("disabled");
  });

  it("forces disabled status even when persisted health still says failed", () => {
    const state = stateWith([], {
      health: {
        bitget: { source_id: "bitget", status: "failed", consecutive_failures: 7 },
      },
    });
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    const row = snapshot.sources.find((s) => s.source_id === "bitget")!;
    expect(row.enabled).toBe(false);
    expect(row.health.status).toBe("disabled");
  });

  it("carries usage stats and meta timing", () => {
    const state = stateWith([], { usage: { date: "2026-11-28", cron_runs: 5, external_requests: 40, successes: 30, failures: 10 } });
    const { snapshot } = buildSnapshot({ state, nowMs: NOW, updateIntervalSec: 60, freshnessSec: 180, cycleId: "t", cycleDurationMs: 900 });
    expect(snapshot.usage.cron_runs).toBe(5);
    expect(snapshot.meta.next_cycle_at).toBe(new Date(NOW + 60_000).toISOString());
    expect(snapshot.meta.cycle_duration_ms).toBe(900);
  });
});
