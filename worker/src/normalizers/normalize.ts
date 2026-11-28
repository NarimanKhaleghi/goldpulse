/**
 * Normalizer: raw parsed price -> standardized NormalizedQuote.
 * All conversions are exact (BigInt fixed-point); the source's declared
 * unit/currency/purity are treated as authoritative, never guessed.
 */
import { Decimal } from "../calculations/decimal.ts";
import { toPerGram, toRial, tomanToRial } from "../calculations/units.ts";
import { TROY_OUNCE_GRAMS, DEFAULT_FRESHNESS_SEC } from "../../../shared/src/constants.ts";
import type { NormalizedQuote, SourceKind, Currency, Purity, WeightUnit, PriceType } from "../../../shared/src/types.ts";
import type { SourceDef, ParsedPrice } from "../sources/types.ts";
import { ParseError } from "../parsers/common.ts";

/** Effective per-quote asset config (registry defaults + parse overrides). */
export interface EffectiveAsset {
  asset_type: SourceKind;
  purity?: Purity;
  weight_unit: WeightUnit;
  currency: Currency;
  price_type: PriceType;
  sanity: { min: string; max: string };
}

export function effectiveAsset(def: SourceDef, p: ParsedPrice): EffectiveAsset {
  const o = p.overrides ?? {};
  return {
    asset_type: (o.asset_type ?? def.asset_type),
    purity: (o.purity ?? def.purity),
    weight_unit: (o.weight_unit ?? def.weight_unit),
    currency: (o.currency ?? def.currency),
    price_type: (o.price_type ?? def.price_type),
    sanity: (o.sanity ?? def.sanity),
  };
}

const TROY = Decimal.from(TROY_OUNCE_GRAMS);

export class ValidationError extends Error {
  code: string;
  constructor(code: string, msg: string) {
    super(msg);
    this.code = code;
  }
}

/**
 * Normalize one parsed price into the canonical space of its asset kind.
 * Throws ValidationError when the value fails sanity bounds.
 */
export function normalizeQuote(
  def: SourceDef,
  key: string,
  p: ParsedPrice,
  nowMs: number,
  latencyMs: number
): NormalizedQuote {
  const asset = effectiveAsset(def, p);
  let price: Decimal;
  try {
    price = Decimal.from(p.price);
  } catch {
    throw new ValidationError("INVALID_NUMBER", `price "${p.price}" is not a valid decimal`);
  }
  if (!price.isPositive()) {
    throw new ValidationError("NON_POSITIVE_PRICE", `price ${price.toString()} <= 0`);
  }

  const q: NormalizedQuote = {
    source_id: key,
    def_id: def.source_id,
    kind: asset.asset_type,
    purity: asset.purity,
    fetched_at: new Date(nowMs).toISOString(),
    source_updated_at: p.source_updated_at,
    validated_at: new Date(nowMs).toISOString(),
    latency_ms: latencyMs,
    status: "ok",
    raw_price: price.toString(),
    raw_currency: asset.currency,
    raw_unit: asset.weight_unit,
    in_average: true,
  };

  switch (asset.asset_type) {
    case "platform_gold":
    case "gold_ref": {
      const perGram = toPerGram(price, asset.weight_unit);
      const rial = toRial(perGram, asset.currency);
      q.rial_per_gram = rial.toString();
      break;
    }
    case "digital_gold": {
      // token = 1 troy ounce of pure (24k) gold, priced in IRT/IRR
      const perOzt = asset.currency === "IRT" ? tomanToRial(price) : price;
      q.rial_per_gram = perOzt.div(TROY).toString();
      break;
    }
    case "usdt": {
      q.irr_per_usdt = (asset.currency === "IRT" ? tomanToRial(price) : price).toString();
      break;
    }
    case "global_xaut":
    case "global_paxg":
    case "global_ref": {
      q.usdt_per_ozt = price.toString();
      break;
    }
    default: {
      const never: never = asset.asset_type;
      throw new ValidationError("UNKNOWN_KIND", `unknown asset kind ${JSON.stringify(never)}`);
    }
  }

  if (p.bid && p.ask) {
    try {
      const bid = Decimal.from(p.bid);
      const ask = Decimal.from(p.ask);
      if (bid.isPositive() && ask.isPositive() && ask.gte(bid)) {
        q.bid = bid.toString();
        q.ask = ask.toString();
        const mid = bid.add(ask).div(Decimal.from(2));
        q.spread_pct = ask.sub(bid).div(mid).mul(Decimal.from(100)).toString();
      }
    } catch {
      // bid/ask are optional extras - ignore malformed ones
    }
  }
  if (p.volume) {
    try {
      const v = Decimal.from(p.volume);
      if (v.isPositive()) q.volume = v.toString();
    } catch {
      // optional
    }
  }

  // sanity bounds on the canonical value
  const canonical = q.rial_per_gram ?? q.usdt_per_ozt ?? q.irr_per_usdt;
  if (canonical) {
    const c = Decimal.from(canonical);
    if (c.lt(Decimal.from(asset.sanity.min)) || c.gt(Decimal.from(asset.sanity.max))) {
      throw new ValidationError(
        "OUT_OF_SANITY_RANGE",
        `normalized ${c.toString()} outside [${asset.sanity.min}, ${asset.sanity.max}]`
      );
    }
  }
  return q;
}

/** Freshness window applied per kind of quote. */
export function freshnessSecFor(kind: SourceKind, configured = DEFAULT_FRESHNESS_SEC): number {
  switch (kind) {
    case "platform_gold":
    case "digital_gold":
      return configured;
    case "usdt":
    case "global_xaut":
    case "global_paxg":
    case "global_ref":
    case "gold_ref":
      return configured;
    default:
      return configured;
  }
}

export { ParseError };
