/**
 * Global ounce calculations.
 *
 * gold_24k_IRR_per_gram = (XAUT_USDT / 31.1034768) * USDT_IRR
 * gold_18k_IRR_per_gram = gold_24k_IRR_per_gram * 0.75
 */
import { Decimal } from "./decimal.ts";
import { TROY_OUNCE_GRAMS } from "../../../shared/src/constants.ts";
import { tomanToRial } from "./units.ts";

const TROY = Decimal.from(TROY_OUNCE_GRAMS);

/** USD-per-ounce * IRR-per-USDT -> IRR per gram of 24k gold. */
export function gold24PerGramIRR(usdtPerOzt: Decimal, irrPerUsdt: Decimal): Decimal {
  const perGramUsdt = usdtPerOzt.div(TROY); // USDT per gram
  return perGramUsdt.mul(irrPerUsdt); // IRR per gram (24k)
}

export function gold18PerGramIRR(usdtPerOzt: Decimal, irrPerUsdt: Decimal): Decimal {
  return gold24PerGramIRR(usdtPerOzt, irrPerUsdt).mul(Decimal.from("0.75"));
}

/** Accepts a USDT price given in Toman and converts it to Rial first. */
export function gold24PerGramIRRFromTomanRate(usdtPerOzt: Decimal, irtPerUsdt: Decimal): Decimal {
  return gold24PerGramIRR(usdtPerOzt, tomanToRial(irtPerUsdt));
}

/** Percentage difference: (domestic - theoretical) / theoretical * 100. */
export function diffPercent(domestic: Decimal, theoretical: Decimal): Decimal {
  if (!theoretical.isPositive()) throw new Error("diffPercent: theoretical must be positive");
  return domestic.sub(theoretical).div(theoretical).mul(Decimal.from(100));
}
