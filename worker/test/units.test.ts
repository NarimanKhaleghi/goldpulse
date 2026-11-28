/**
 * Unit conversion tests (section 5 of the spec):
 * Toman->Rial x10, mg->gram x1000, fixed-weight->per-gram, misqal, troy ounce.
 */
import { describe, it, expect } from "vitest";
import { Decimal } from "../src/calculations/decimal.ts";
import { tomanToRial, perMgToPerGram, perMisqalToPerGram, perOztToPerGram, totalToPerGram, toPerGram, toRial } from "../src/calculations/units.ts";

describe("unit conversions", () => {
  it("converts Toman to Rial by exactly x10", () => {
    expect(tomanToRial(Decimal.from("26000000")).toString()).toBe("260000000");
    expect(tomanToRial(Decimal.from("294000")).toString()).toBe("2940000");
  });

  it("converts price-per-milligram to price-per-gram (x1000)", () => {
    // Digikala Gold observed 261,136 IRR per milligram (2026-11-28)
    expect(perMgToPerGram(Decimal.from("261136")).toString()).toBe("261136000");
  });

  it("converts price-per-misqal to price-per-gram (misqal = 4.6083 g)", () => {
    // Tlyn observed mesqal = 112,344,500 IRT (2026-11-28)
    expect(perMisqalToPerGram(Decimal.from("112344500")).toString()).toBe("24378729.68339735");
  });

  it("converts troy ounce quotes to per-gram in Rial", () => {
    // Wallex XAUTTMN observed 1,075,200,000 IRT per ozt (2026-11-28)
    const irr = tomanToRial(Decimal.from("1075200000"));
    expect(perOztToPerGram(irr).toString()).toBe("345684827.10588805");
  });

  it("computes per-gram from a fixed weight", () => {
    expect(totalToPerGram(Decimal.from("1000000"), Decimal.from("2.5")).toString()).toBe("400000");
  });

  it("toPerGram dispatches all registry units", () => {
    expect(toPerGram(Decimal.from("1000"), "gram").toString()).toBe("1000");
    expect(toPerGram(Decimal.from("1"), "milligram").toString()).toBe("1000");
    expect(toPerGram(Decimal.from("4608.3"), "misqal").toString()).toBe("1000");
  });

  it("toRial handles IRR/IRT and refuses USD without a rate", () => {
    expect(toRial(Decimal.from("294000"), "IRT").toString()).toBe("2940000");
    expect(toRial(Decimal.from("2940000"), "IRR").toString()).toBe("2940000");
    expect(() => toRial(Decimal.from(10), "USDT")).toThrow();
    expect(() => toRial(Decimal.from(10), "USD")).toThrow();
  });
});
