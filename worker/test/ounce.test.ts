/**
 * Global ounce math tests. Expected strings independently computed with
 * Python decimal (ROUND_HALF_EVEN) on 2026-11-28.
 */
import { describe, it, expect } from "vitest";
import { Decimal } from "../src/calculations/decimal.ts";
import {
  gold24PerGramIRR,
  gold18PerGramIRR,
  gold24PerGramIRRFromTomanRate,
  diffPercent,
} from "../src/calculations/ounce.ts";
import { TROY_OUNCE_GRAMS } from "../../shared/src/constants.ts";

describe("troy ounce calculations", () => {
  it("uses the exact troy ounce constant", () => {
    expect(TROY_OUNCE_GRAMS).toBe("31.1034768");
    expect(Decimal.from(TROY_OUNCE_GRAMS).toFixed(7)).toBe("31.1034768");
  });

  it("computes 24k IRR/gram from XAUT/USDT and USDT/IRR", () => {
    // XAUT=3650.50 USDT, USDT=2,940,000 IRR
    // Reference (python decimal, full precision): 345056923.0254027421140263008
    // Our fixed-point pipeline rounds intermediates at 8dp => abs error < 0.01 IRR
    // on a ~3.45e8 IRR value (relative error ~3e-11).
    const g24 = gold24PerGramIRR(Decimal.from("3650.5"), Decimal.from("2940000"));
    expect(Math.abs(Number(g24.toString()) - 345056923.02540274)).toBeLessThan(0.01);
  });

  it("computes 18k IRR/gram as 24k * 0.75", () => {
    const g18 = gold18PerGramIRR(Decimal.from("3650.5"), Decimal.from("2940000"));
    // Reference: 258792692.2690520565855197256
    expect(Math.abs(Number(g18.toString()) - 258792692.26905206)).toBeLessThan(0.01);
  });

  it("matches the direct cross-multiplied formula (x18)/(x24)", () => {
    const direct = Decimal.from("3650.5")
      .mul(Decimal.from("2940000"))
      .mulRatio(18n, 24n)
      .div(Decimal.from("31.1034768"));
    // single-rounding differences are tolerated (<= 1e-6 relative)
    const ref = gold18PerGramIRR(Decimal.from("3650.5"), Decimal.from("2940000"));
    const relDiff = direct.sub(ref).abs().div(ref).toNumber();
    expect(relDiff).toBeLessThan(1e-6);
  });

  it("accepts a Toman-denominated USDT rate", () => {
    const viaToman = gold24PerGramIRRFromTomanRate(Decimal.from("3650.5"), Decimal.from("294000"));
    expect(Math.abs(Number(viaToman.toString()) - 345056923.02540274)).toBeLessThan(0.01);
  });

  it("computes domestic vs theoretical difference in percent", () => {
    const g18 = gold18PerGramIRR(Decimal.from("3650.5"), Decimal.from("2940000"));
    const pct = diffPercent(Decimal.from("260000000"), g18);
    expect(pct.toFixed(2)).toBe("0.47");
    // symmetric sanity: negative when domestic is cheaper
    const neg = diffPercent(Decimal.from("200000000"), g18);
    expect(Number(neg.toFixed(2))).toBeLessThan(0);
  });

  it("refuses a non-positive theoretical base", () => {
    expect(() => diffPercent(Decimal.from(1), Decimal.zero())).toThrow();
  });
});
