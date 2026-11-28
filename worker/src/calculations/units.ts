/**
 * Unit conversions. Every source declares its unit EXPLICITLY in the
 * registry - the system never guesses Toman vs Rial from the magnitude.
 */
import { Decimal } from "./decimal.ts";
import { TROY_OUNCE_GRAMS, MISQAL_GRAMS } from "../../../shared/src/constants.ts";
import type { WeightUnit } from "../../../shared/src/types.ts";

/** Toman -> Rial: multiply by 10 (exact). */
export function tomanToRial(priceToman: Decimal): Decimal {
  return priceToman.scaleByPow10(1);
}

/** Price per milligram -> price per gram (exact x1000). */
export function perMgToPerGram(pricePerMg: Decimal): Decimal {
  return pricePerMg.scaleByPow10(3);
}

/** Price per misqal -> price per gram (misqal = 4.6083 g). */
export function perMisqalToPerGram(pricePerMisqal: Decimal): Decimal {
  return pricePerMisqal.div(Decimal.from(MISQAL_GRAMS));
}

/** Price per troy ounce -> price per gram. */
export function perOztToPerGram(pricePerOzt: Decimal): Decimal {
  return pricePerOzt.div(Decimal.from(TROY_OUNCE_GRAMS));
}

/** Total price for a given weight -> price per gram. */
export function totalToPerGram(total: Decimal, weightGrams: Decimal): Decimal {
  if (!weightGrams.isPositive()) throw new Error("totalToPerGram: weight must be positive");
  return total.div(weightGrams);
}

/**
 * Normalize a price quoted in `unit` into price-per-gram in the same currency.
 * For "ozt" the quote must be per troy ounce.
 */
export function toPerGram(price: Decimal, unit: WeightUnit): Decimal {
  switch (unit) {
    case "gram":
      return price;
    case "milligram":
      return perMgToPerGram(price);
    case "misqal":
      return perMisqalToPerGram(price);
    case "ozt":
      return perOztToPerGram(price);
    default: {
      const never: never = unit;
      throw new Error(`toPerGram: unknown unit ${JSON.stringify(never)}`);
    }
  }
}

/**
 * Normalize a price quoted in `currency` into Rial.
 * IRT (Toman) -> x10. IRR/USD/USDT pass through unchanged; converting USD or
 * USDT into Rial REQUIRES an exchange rate and is done in calculations/ounce.ts.
 */
export function toRial(price: Decimal, currency: "IRR" | "IRT" | "USD" | "USDT"): Decimal {
  switch (currency) {
    case "IRR":
      return price;
    case "IRT":
      return tomanToRial(price);
    case "USD":
    case "USDT":
      throw new Error("toRial: USD/USDT requires a rate; use calculations/ounce.ts");
    default: {
      const never: never = currency;
      throw new Error(`toRial: unknown currency ${JSON.stringify(never)}`);
    }
  }
}
