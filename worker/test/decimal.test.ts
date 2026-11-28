/**
 * Exact decimal arithmetic tests. Expected values for the cross-language
 * vectors were independently computed with Python's decimal module
 * (ROUND_HALF_EVEN) on 2026-11-28.
 */
import { describe, it, expect } from "vitest";
import { Decimal, normalizeNumericString } from "../src/calculations/decimal.ts";

describe("Decimal", () => {
  it("parses and formats without float drift", () => {
    expect(Decimal.from("25905121").toString()).toBe("25905121");
    expect(Decimal.from("3650.5").toString()).toBe("3650.5");
    expect(Decimal.from("0.1").add(Decimal.from("0.2")).toString()).toBe("0.3");
  });

  it("normalizes Persian digits and separators", () => {
    expect(normalizeNumericString("۲۵٬۹۰۹٬۰۰۰")).toBe("25909000");
    expect(normalizeNumericString("1,175,200")).toBe("1175200");
    expect(normalizeNumericString(" ۱۲۳۴٫۵ ")).toBe("1234.5");
  });

  it("rejects invalid numeric strings", () => {
    expect(() => Decimal.from("12abc")).toThrow();
    expect(() => Decimal.from("")).toThrow();
    expect(() => Decimal.from("NaN")).toThrow();
  });

  it("rounds half-to-even on multiply", () => {
    // 0.00000003 * 0.5 = 0.0000000015 -> 8dp scale -> exactly half -> to even (2)
    expect(Decimal.from("0.00000003").mul(Decimal.from("0.5")).toString()).toBe("0.00000002");
    // 0.00000005 * 0.5 -> half -> to even (2)
    expect(Decimal.from("0.00000005").mul(Decimal.from("0.5")).toString()).toBe("0.00000002");
    // 0.00000007 * 0.5 -> half -> to even (4)
    expect(Decimal.from("0.00000007").mul(Decimal.from("0.5")).toString()).toBe("0.00000004");
  });

  it("divides with half-even rounding", () => {
    expect(Decimal.from(1).div(Decimal.from(2)).toString()).toBe("0.5");
    expect(Decimal.from(10).div(Decimal.from(4)).toString()).toBe("2.5");
    expect(Decimal.from(7).div(Decimal.from(2)).toString()).toBe("3.5");
  });

  it("mulRatio performs exact rational scaling with one rounding", () => {
    expect(Decimal.from("345710000").mulRatio(18n, 24n).toString()).toBe("259282500");
    expect(Decimal.from("259320000").mulRatio(24n, 18n).toString()).toBe("345760000");
  });

  it("min/max/cmp/abs", () => {
    expect(Decimal.min(Decimal.from(5), Decimal.from(3)).toString()).toBe("3");
    expect(Decimal.max(Decimal.from(5), Decimal.from(3)).toString()).toBe("5");
    expect(Decimal.from("-5").abs().toString()).toBe("5");
    expect(Decimal.from(5).cmp(Decimal.from(5))).toBe(0);
    expect(Decimal.from(5).gt(Decimal.from(3))).toBe(true);
  });

  it("toFixed formats with requested decimals", () => {
    expect(Decimal.from("1234.56789").toFixed(2)).toBe("1234.57");
    expect(Decimal.from("1234.5").toFixed(2)).toBe("1234.50");
    expect(Decimal.from("0.4665153874178078298844534247").toFixed(2)).toBe("0.47");
  });

  it("sums many values exactly", () => {
    const vals = ["260420000", "259090000", "260050000"].map((v) => Decimal.from(v));
    expect(Decimal.sum(vals).toString()).toBe("779560000");
  });
});
