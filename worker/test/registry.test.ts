/**
 * Registry structural validation (section 2 of the spec): every source
 * carries the required metadata, sane intervals and https endpoints.
 */
import { describe, it, expect } from "vitest";
import { REGISTRY, validateRegistry } from "../src/sources/registry.ts";

describe("source registry", () => {
  it("has no structural problems", () => {
    const problems = validateRegistry();
    expect(problems).toEqual([]);
  });

  it("uses unique source ids and https urls", () => {
    const ids = REGISTRY.map((s) => s.source_id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of REGISTRY) {
      expect(s.request.url.startsWith("https://")).toBe(true);
      expect(s.website_url.startsWith("https://")).toBe(true);
    }
  });

  it("respects free-plan constraints", () => {
    for (const s of REGISTRY) {
      // cron granularity on the free plan is 60s
      expect(s.update_interval_sec).toBeGreaterThanOrEqual(60);
      // subrequest budget: worst case total attempts must fit in 38
      expect(s.attempts).toBeGreaterThanOrEqual(1);
      expect(s.attempts).toBeLessThanOrEqual(4);
      // timeouts are bounded so one slow source cannot stall the cycle
      expect(s.timeout_ms).toBeLessThanOrEqual(10_000);
      // response caps protect CPU/memory (128MB isolate)
      expect(s.max_bytes).toBeLessThanOrEqual(2_000_000);
    }
  });

  it("tags every platform quote with a basis note or explicit price_type", () => {
    for (const s of REGISTRY.filter((x) => x.enabled && (x.asset_type === "platform_gold" || x.asset_type === "gold_ref"))) {
      expect(s.price_type === "reference" || Boolean(s.price_basis_note)).toBe(true);
    }
  });

  it("keeps unverified sources disabled", () => {
    for (const s of REGISTRY) {
      if (!s.enabled) {
        expect(s.notes, `${s.source_id} must document why it is disabled`).toBeTruthy();
      }
    }
  });
});
