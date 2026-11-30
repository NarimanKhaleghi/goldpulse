/**
 * Smart aggregation: freshness filtering, outlier detection (modified
 * Z-score via MAD) and summary statistics. Outliers are NEVER silently
 * dropped - every exclusion is reported with its reason.
 */
import { Decimal } from "./decimal.ts";
import type { ExcludedItem } from "../../../shared/src/types.ts";

export interface ValuedItem {
  source_id: string;
  value: Decimal;
  fetched_at_ms: number;
  /**
   * Per-source freshness window. A slow source (Taline publishes every 300s)
   * can never satisfy a global 180s window, so each source gets
   * `max(global, update_interval + 60)` and stops flapping to "stale".
   */
  max_age_sec?: number;
}

export interface Summary {
  avg: Decimal;
  median: Decimal;
  min: Decimal;
  max: Decimal;
  valid: ValuedItem[];
  excluded: ExcludedItem[];
}

/** A price is fresh when its fetch happened within maxAgeSec of now. */
export function isFresh(fetchedAtMs: number, nowMs: number, maxAgeSec: number): boolean {
  return nowMs - fetchedAtMs >= 0 && nowMs - fetchedAtMs <= maxAgeSec * 1000;
}

export function freshOnly(items: ValuedItem[], nowMs: number, maxAgeSec: number): {
  fresh: ValuedItem[];
  excluded: ExcludedItem[];
} {
  const fresh: ValuedItem[] = [];
  const excluded: ExcludedItem[] = [];
  for (const it of items) {
    const limit = it.max_age_sec ?? maxAgeSec;
    if (isFresh(it.fetched_at_ms, nowMs, limit)) fresh.push(it);
    else
      excluded.push({
        source_id: it.source_id,
        value: it.value.toString(),
        reason: `stale: fetched ${Math.round((nowMs - it.fetched_at_ms) / 1000)}s ago > ${limit}s`,
      });
  }
  return { fresh, excluded };
}

export function mean(values: Decimal[]): Decimal {
  if (values.length === 0) throw new Error("mean: empty");
  return Decimal.sum(values).div(Decimal.from(values.length));
}

export function median(values: Decimal[]): Decimal {
  if (values.length === 0) throw new Error("median: empty");
  const sorted = [...values].sort((a, b) => a.cmp(b));
  const n = sorted.length;
  const mid = Math.floor(n / 2);
  if (n % 2 === 1) return sorted[mid];
  return sorted[mid - 1].add(sorted[mid]).div(Decimal.from(2));
}

/**
 * Modified Z-score outlier detection:
 *   M_i = 0.6745 * (x_i - median) / MAD ; flag |M_i| > threshold (3.5).
 *
 * Two guards keep this honest on the small samples this project actually has:
 *  - MAD is meaningless below `minSamples` (default 4) values: with 3 quotes,
 *    two nearly identical prices collapse the MAD and a 0.3% difference looks
 *    like a 6-sigma outlier. Below the minimum we rely on the per-source
 *    `sanity` bounds in the registry instead.
 *  - A value must also be at least `minRelativeDeviation` (default 5%) away
 *    from the median, so statistically "significant" but economically trivial
 *    deviations are never dropped.
 *
 * Returns indices of flagged items plus the computed MAD (0 when nothing is
 * evaluated or all values are identical).
 */
export function madOutliers(
  values: Decimal[],
  threshold = 3.5,
  opts: { minSamples?: number; minRelativeDeviation?: string } = {}
): { flagged: number[]; mad: Decimal } {
  const minSamples = Math.max(3, opts.minSamples ?? 4);
  const minRelDev = Decimal.from(opts.minRelativeDeviation ?? "0.05");
  if (values.length < minSamples) return { flagged: [], mad: Decimal.zero() };
  const med = median(values);
  const devs = values.map((v) => v.sub(med).abs());
  const mad = median(devs);
  if (mad.isZero()) return { flagged: [], mad };
  const c = Decimal.from("0.6745");
  const flagged: number[] = [];
  devs.forEach((d, i) => {
    const z = d.mul(c).div(mad);
    const relDev = med.isZero() ? Decimal.zero() : d.div(med.abs());
    if (z.gt(Decimal.from(threshold)) && relDev.gt(minRelDev)) flagged.push(i);
  });
  return { flagged, mad };
}

/**
 * Full pipeline: drop non-fresh + non-positive, flag outliers, then compute
 * summary over the remaining values. All exclusions carry reasons.
 */
export function summarize(
  items: ValuedItem[],
  opts: { nowMs: number; maxAgeSec: number; outlierThreshold?: number }
): Summary {
  const excluded: ExcludedItem[] = [];

  // 1) freshness
  const { fresh, excluded: staleExcl } = freshOnly(items, opts.nowMs, opts.maxAgeSec);
  excluded.push(...staleExcl);

  // 2) basic validity (positive, finite already guaranteed by Decimal parse)
  const validPos = fresh.filter((it) => {
    if (!it.value.isPositive()) {
      excluded.push({ source_id: it.source_id, value: it.value.toString(), reason: "invalid: non-positive price" });
      return false;
    }
    return true;
  });

  // 3) outliers
  const { flagged } = madOutliers(
    validPos.map((i) => i.value),
    opts.outlierThreshold ?? 3.5
  );
  const kept = validPos.filter((it, idx) => {
    if (flagged.includes(idx)) {
      excluded.push({
        source_id: it.source_id,
        value: it.value.toString(),
        reason: `outlier: modified Z-score > ${opts.outlierThreshold ?? 3.5} and >5% from median (MAD test)`,
      });
      return false;
    }
    return true;
  });

  if (kept.length === 0) {
    return { avg: Decimal.zero(), median: Decimal.zero(), min: Decimal.zero(), max: Decimal.zero(), valid: kept, excluded };
  }
  const values = kept.map((i) => i.value);
  let minV = values[0];
  let maxV = values[0];
  for (const v of values) {
    if (v.lt(minV)) minV = v;
    if (v.gt(maxV)) maxV = v;
  }
  return {
    avg: mean(values),
    median: median(values),
    min: minV,
    max: maxV,
    valid: kept,
    excluded,
  };
}
