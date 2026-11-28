/**
 * Purity (karat) conversions.
 *   18k = 75% pure, 24k = 100% pure.
 *   price_18 = price_24 * 18/24 ; price_24 = price_18 * 24/18
 */
import { Decimal } from "./decimal.ts";
import type { Purity } from "../../../shared/src/types.ts";

const P18 = Decimal.from("0.75");

export function toKarat(price24PerGram: Decimal, target: Purity): Decimal {
  switch (target) {
    case 24:
      return price24PerGram;
    case 18:
      return price24PerGram.mul(P18);
    default: {
      const never: never = target;
      throw new Error(`toKarat: unsupported purity ${JSON.stringify(never)}`);
    }
  }
}

export function to18k(price24PerGram: Decimal): Decimal {
  return price24PerGram.mul(P18);
}

/** x24 = x18 * 24/18 (exact single rounding via mulRatio). */
export function to24k(price18PerGram: Decimal): Decimal {
  return price18PerGram.mulRatio(24n, 18n);
}

/** Convert any purity quote into an 18k-equivalent per-gram price. */
export function to18Equivalent(pricePerGram: Decimal, purity: Purity): Decimal {
  return purity === 18 ? pricePerGram : to18k(pricePerGram);
}
