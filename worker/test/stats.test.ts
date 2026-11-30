/**
 * Aggregation tests: freshness, validity, MAD outliers, mean/median and
 * transparent exclusion reporting.
 */
import { describe, it, expect } from "vitest";
import { Decimal } from "../src/calculations/decimal.ts";
import { mean, median, madOutliers, summarize, freshOnly, isFresh } from "../src/calculations/stats.ts";
import type { ValuedItem } from "../src/calculations/stats.ts";

const NOW = Date.parse("2026-11-28T10:00:00Z");

function item(id: string, value: string, ageSec: number): ValuedItem {
  return { source_id: id, value: Decimal.from(value), fetched_at_ms: NOW - ageSec * 1000 };
}

describe("mean/median", () => {
  it("computes exact mean", () => {
    const vals = ["260420000", "259090000", "260050000"].map((v) => Decimal.from(v));
    expect(mean(vals).toString()).toBe("259853333.33333333");
  });

  it("computes median (odd and even)", () => {
    expect(median(["1", "3", "2"].map((v) => Decimal.from(v))).toString()).toBe("2");
    expect(median(["1", "2", "3", "4"].map((v) => Decimal.from(v))).toString()).toBe("2.5");
  });
});

describe("freshness", () => {
  it("marks prices within the window fresh", () => {
    expect(isFresh(NOW - 60_000, NOW, 180)).toBe(true);
    expect(isFresh(NOW - 181_000, NOW, 180)).toBe(false);
    expect(isFresh(NOW + 5_000, NOW, 180)).toBe(false); // clock skew from future is not fresh
  });

  it("freshOnly reports stale exclusions with reasons", () => {
    const r = freshOnly([item("a", "100", 10), item("b", "100", 400)], NOW, 180);
    expect(r.fresh.length).toBe(1);
    expect(r.excluded[0].source_id).toBe("b");
    expect(r.excluded[0].reason).toContain("stale");
  });
});

describe("MAD outliers", () => {
  it("flags extreme deviations with modified Z-score", () => {
    const vals = ["99", "100", "101", "100", "220"].map((v) => Decimal.from(v));
    const { flagged, mad } = madOutliers(vals);
    expect(flagged).toEqual([4]);
    expect(mad.toString()).toBe("1");
  });

  it("does not flag when MAD is zero (identical values)", () => {
    const vals = ["100", "100", "100", "5000000"].map((v) => Decimal.from(v));
    // median=100, deviations=[0,0,0,4999900] -> MAD = median = 0 -> skipped
    const { flagged } = madOutliers(vals);
    expect(flagged).toEqual([]);
  });

  it("skips small samples", () => {
    expect(madOutliers(["100", "200"].map((v) => Decimal.from(v))).flagged).toEqual([]);
  });

  it("does not drop a real platform that is 0.35% off the median (3 samples)", () => {
    // Live regression 2026-11-29: azki 265,000,000 / gerami 264,902,530 /
    // hamrahgold 265,920,000 were treated as [kept, kept, outlier] because the
    // MAD collapsed to ~97k on two nearly identical prices.
    const vals = ["265000000", "264902530", "265920000"].map((v) => Decimal.from(v));
    expect(madOutliers(vals).flagged).toEqual([]);
  });

  it("still flags an extreme value once there are enough samples", () => {
    const vals = ["260000000", "259000000", "261000000", "260500000", "999999999"].map((v) => Decimal.from(v));
    expect(madOutliers(vals).flagged).toEqual([4]);
  });

  it("requires a material relative deviation, not just a high Z-score", () => {
    // 2% away from the median with a tight MAD: statistically loud, economically
    // meaningless for gold prices.
    const vals = ["100", "100.5", "102", "100.2", "100.1"].map((v) => Decimal.from(v));
    expect(madOutliers(vals).flagged).toEqual([]);
  });
});

describe("summarize", () => {
  it("honours a per-source freshness window", () => {
    const items = [
      { source_id: "slow", value: Decimal.from("300"), fetched_at_ms: NOW - 240_000, max_age_sec: 360 },
      { source_id: "fast", value: Decimal.from("310"), fetched_at_ms: NOW - 240_000 },
    ];
    const s = summarize(items, { nowMs: NOW, maxAgeSec: 180 });
    const reasons = Object.fromEntries(s.excluded.map((e) => [e.source_id, e.reason]));
    expect(s.valid.map((v) => v.source_id)).toEqual(["slow"]);
    expect(reasons.fast).toContain("> 180s");
  });

  it("drops stale, non-positive and outlier values with reasons", () => {
    const items = [
      item("s1", "260000000", 10),
      item("s2", "259000000", 20),
      item("s3", "0", 15),
      item("s4", "261000000", 25),
      item("s5", "999999999", 30), // outlier
      item("s6", "260500000", 400), // stale
    ];
    const s = summarize(items, { nowMs: NOW, maxAgeSec: 180, outlierThreshold: 3.5 });
    expect(s.valid.length).toBe(3);
    expect(s.avg.toString()).toBe(Decimal.sum([260000000, 259000000, 261000000].map((v) => Decimal.from(v))).div(Decimal.from(3)).toString());
    const reasons = Object.fromEntries(s.excluded.map((e) => [e.source_id, e.reason]));
    expect(reasons.s3).toContain("non-positive");
    expect(reasons.s5).toContain("outlier");
    expect(reasons.s6).toContain("stale");
  });

  it("returns zeros with exclusions when nothing is valid", () => {
    const s = summarize([item("x", "-5", 10), item("y", "100", 900)], { nowMs: NOW, maxAgeSec: 180 });
    expect(s.valid.length).toBe(0);
    expect(s.avg.toString()).toBe("0");
    expect(s.excluded.length).toBe(2);
  });
});
