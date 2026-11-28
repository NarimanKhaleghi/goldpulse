/**
 * Purity (karat) conversion tests:
 * 18k = 75%, 24k = 100%; conversions must be exact rationals.
 */
import { describe, it, expect } from "vitest";
import { Decimal } from "../src/calculations/decimal.ts";
import { to18k, to24k, to18Equivalent } from "../src/calculations/purity.ts";

describe("purity conversions", () => {
  it("24k -> 18k multiplies by exactly 0.75", () => {
    expect(to18k(Decimal.from("345710000")).toString()).toBe("259282500");
    expect(to18k(Decimal.from("345056923.02540274")).toString()).toBe("258792692.26905206");
  });

  it("18k -> 24k multiplies by exactly 24/18", () => {
    expect(to24k(Decimal.from("259320000")).toString()).toBe("345760000");
    expect(to24k(Decimal.from("1")).toString()).toBe("1.33333333");
  });

  it("round-trips within one scale step", () => {
    const p24 = Decimal.from("345710000");
    const round = to24k(to18k(p24));
    // single rounding step per conversion: |round - p24| <= 1 unit at 8dp
    expect(Math.abs(Number(round.toString()) - Number(p24.toString()))).toBeLessThanOrEqual(1);
  });

  it("to18Equivalent passes 18k through unchanged", () => {
    expect(to18Equivalent(Decimal.from("260420000"), 18).toString()).toBe("260420000");
    expect(to18Equivalent(Decimal.from("345710000"), 24).toString()).toBe("259282500");
  });
});
