/**
 * Exact fixed-point decimal arithmetic on BigInt (scale 8).
 *
 * Why: prices in the billions of Rial must never drift through float64
 * rounding. Every conversion in GoldPulse goes through this module.
 * Rounding rule: round-half-even (banker's rounding) for deterministic,
 * unbiased results.
 */

const SCALE = 8;
const POW = 10n ** BigInt(SCALE);

export class Decimal {
  /** value scaled by 1e8 */
  readonly v: bigint;

  private constructor(v: bigint) {
    this.v = v;
  }

  static from(x: string | number | bigint | Decimal): Decimal {
    if (x instanceof Decimal) return x;
    if (typeof x === "bigint") return new Decimal(x * POW);
    if (typeof x === "number") {
      if (!Number.isFinite(x)) throw new Error(`Decimal.from: non-finite number ${x}`);
      // Route through string to avoid binary float artifacts.
      return Decimal.from(x.toPrecision(17));
    }
    const raw = normalizeNumericString(x);
    const neg = raw.startsWith("-");
    const s = neg || raw.startsWith("+") ? raw.slice(1) : raw;
    if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Decimal.from: invalid numeric string "${x}"`);
    const body = s;
    const [int, frac = ""] = body.split(".");
    const fracPadded = (frac + "0".repeat(SCALE + 1)).slice(0, SCALE + 1);
    // keep one extra digit for rounding
    let base = BigInt(int) * 10n ** BigInt(SCALE);
    const extra = BigInt(fracPadded);
    base += extra / 10n;
    const roundDigit = extra % 10n;
    if (roundDigit >= 5n) base += 1n;
    return new Decimal(neg ? -base : base);
  }

  static zero(): Decimal {
    return new Decimal(0n);
  }

  static sum(values: Decimal[]): Decimal {
    return values.reduce((acc, d) => acc.add(d), Decimal.zero());
  }

  static min(a: Decimal, b: Decimal): Decimal {
    return a.v <= b.v ? a : b;
  }

  static max(a: Decimal, b: Decimal): Decimal {
    return a.v >= b.v ? a : b;
  }

  add(other: Decimal): Decimal {
    return new Decimal(this.v + other.v);
  }

  sub(other: Decimal): Decimal {
    return new Decimal(this.v - other.v);
  }

  neg(): Decimal {
    return new Decimal(-this.v);
  }

  abs(): Decimal {
    return this.v < 0n ? this.neg() : this;
  }

  mul(other: Decimal): Decimal {
    return new Decimal(divRound(this.v * other.v, POW));
  }

  div(other: Decimal): Decimal {
    if (other.v === 0n) throw new Error("Decimal.div: division by zero");
    return new Decimal(divRound(this.v * POW, other.v));
  }

  /** Exact rational multiply by num/den (e.g. 18/24) with a single rounding. */
  mulRatio(num: bigint, den: bigint): Decimal {
    if (den === 0n) throw new Error("Decimal.mulRatio: denominator is zero");
    return new Decimal(divRound(this.v * num, den));
  }

  scaleByPow10(n: number): Decimal {
    if (n === 0) return this;
    if (n > 0) return new Decimal(this.v * 10n ** BigInt(n));
    return new Decimal(divRound(this.v, 10n ** BigInt(-n)));
  }

  cmp(other: Decimal): number {
    return this.v < other.v ? -1 : this.v > other.v ? 1 : 0;
  }

  lt(o: Decimal): boolean { return this.cmp(o) < 0; }
  lte(o: Decimal): boolean { return this.cmp(o) <= 0; }
  gt(o: Decimal): boolean { return this.cmp(o) > 0; }
  gte(o: Decimal): boolean { return this.cmp(o) >= 0; }
  eq(o: Decimal): boolean { return this.v === o.v; }
  isZero(): boolean { return this.v === 0n; }
  isPositive(): boolean { return this.v > 0n; }

  /** Plain decimal string without separators; trims trailing zeros. */
  toString(): string {
    const neg = this.v < 0n;
    const abs = neg ? -this.v : this.v;
    const int = abs / POW;
    const frac = (abs % POW).toString().padStart(SCALE, "0").replace(/0+$/, "");
    return (neg ? "-" : "") + int.toString() + (frac ? "." + frac : "");
  }

  /** Fixed decimals string, e.g. toFixed(2). */
  toFixed(n: number): string {
    const neg = this.v < 0n;
    const abs = neg ? -this.v : this.v;
    const p = 10n ** BigInt(SCALE - n);
    const q = divRound(abs, p);
    const int = q / 10n ** BigInt(n);
    const frac = (q % 10n ** BigInt(n)).toString().padStart(n, "0");
    return (neg ? "-" : "") + int.toString() + (n > 0 ? "." + frac : "");
  }

  toNumber(): number {
    return Number(this.toString());
  }
}

function divRound(num: bigint, den: bigint): bigint {
  const neg = num < 0n !== den < 0n;
  const n = num < 0n ? -num : num;
  const d = den < 0n ? -den : den;
  let q = n / d;
  const r = n - q * d;
  const twice = r * 2n;
  if (twice > d || (twice === d && (q % 2n === 1n))) q += 1n;
  return neg ? -q : q;
}

/** Trim separators/spaces and convert Persian/Arabic digits to ASCII. */
export function normalizeNumericString(input: string): string {
  let s = input.trim();
  const map: Record<string, string> = {
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
    "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  };
  s = s.replace(/[۰-۹٠-٩]/g, (c) => map[c] ?? c);
  s = s.replace(/٫/g, ".");
  s = s.replace(/[,\s٬،]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  return s;
}
