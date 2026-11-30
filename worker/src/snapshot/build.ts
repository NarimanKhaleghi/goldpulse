/**
 * Snapshot builder: merges the quote store into one validated, versioned
 * public document. This is the ONLY place averages are computed, so the
 * frontend and the worker can never disagree.
 */
import { Decimal } from "../calculations/decimal.ts";
import { to18Equivalent, toKarat } from "../calculations/purity.ts";
import { gold18PerGramIRR, gold24PerGramIRR, diffPercent } from "../calculations/ounce.ts";
import { summarize, isFresh, type ValuedItem } from "../calculations/stats.ts";
import { APP_NAME, SNAPSHOT_VERSION } from "../../../shared/src/constants.ts";
import type {
  CollectorState,
  NormalizedQuote,
  PlatformQuote,
  Snapshot,
  TheoreticalPrices,
  XautQuote,
  UsdtQuote,
  GoldAggregate,
  SourceHealth,
  Purity,
} from "../../../shared/src/types.ts";
import { REGISTRY } from "../sources/registry.ts";

export interface BuildInput {
  state: CollectorState;
  nowMs: number;
  updateIntervalSec: number;
  freshnessSec: number;
  cycleId: string;
  cycleDurationMs: number;
  /** which storage adapter served this cycle (diagnostics only). */
  storageBackend?: "durable_object" | "kv" | "none";
  /** health updates from THIS cycle (override persisted ones) */
  cycleHealths?: Map<string, SourceHealth>;
}

const PURCHASABLE = new Set(["platform_gold", "digital_gold"]);
const PURCHASABLE_PRED = (q: PlatformQuote): boolean => PURCHASABLE.has(q.kind);

function canonicalOf(q: NormalizedQuote): string | undefined {
  return q.rial_per_gram ?? q.usdt_per_ozt ?? q.irr_per_usdt;
}

export function buildSnapshot(input: BuildInput): { snapshot: Snapshot; state: CollectorState } {
  const { state, nowMs } = input;
  const defById = new Map(REGISTRY.map((d) => [d.source_id, d]));

  // ---------- platform quotes ----------
  /**
   * Freshness is per source: `max(global freshness, source update interval + 60s)`.
   * Taline publishes every 300s, so a flat 180s window would flip its quote to
   * "stale" for two minutes of every cycle and drop it from the 24k average.
   */
  const maxAgeFor = (sourceId: string): number => {
    const def = defById.get(sourceId.split("#")[0]);
    const interval = def?.update_interval_sec ?? 60;
    return Math.max(input.freshnessSec, interval + 60);
  };

  const platformQuotes = Object.values(state.quotes).filter(
    (q) => PURCHASABLE.has(q.kind) || q.kind === "gold_ref"
  );
  const platformRows: PlatformQuote[] = platformQuotes.map((q) => {
    const def = defById.get(q.def_id ?? q.source_id) ?? defById.get(q.source_id.split("#")[0]);
    const maxAge = maxAgeFor(q.def_id ?? q.source_id);
    const fresh = isFresh(Date.parse(q.fetched_at), nowMs, maxAge);
    const prev = state.prev_prices[q.source_id];
    let change: string | undefined;
    if (prev && q.rial_per_gram) {
      const old = Decimal.from(prev.price);
      if (old.isPositive()) {
        change = Decimal.from(q.rial_per_gram).sub(old).div(old).mul(Decimal.from(100)).toFixed(2);
      }
    }
    const purity: Purity = q.purity ?? (q.kind === "digital_gold" ? 24 : (def?.purity ?? 18));
    return {
      ...q,
      status: fresh ? "ok" : "stale",
      in_average: fresh && q.kind !== "gold_ref",
      excluded_reason: !fresh
        ? `stale > ${input.freshnessSec}s`
        : q.kind === "gold_ref"
          ? "reference price (not a platform sell quote)"
          : q.excluded_reason,
      platform_name: def?.platform_name ?? q.source_id,
      purity,
      logo_url: def?.logo_url,
      link: def?.price_page_url ?? def?.website_url ?? "",
      price_basis_note: def?.price_basis_note ?? (q.kind === "gold_ref" ? "قیمت مرجع بازار" : undefined),
      price_type: def?.price_type ?? (q.kind === "gold_ref" ? "reference" : "last"),
      change_pct_vs_prev: change,
    };
  });

  // ---------- gold aggregates ----------
  // NOTE: stale rows are PASSED INTO summarize so the exclusion list carries
  // an explicit "stale" reason; summarize handles freshness + outliers.
  const valued = (pred: (q: PlatformQuote) => boolean, toValue: (q: PlatformQuote) => Decimal): ValuedItem[] =>
    platformRows.filter(pred).map((q) => ({
      source_id: q.source_id,
      value: toValue(q),
      fetched_at_ms: Date.parse(q.fetched_at),
      max_age_sec: maxAgeFor(q.def_id ?? q.source_id),
    }));

  const gold18Summary = summarize(
    valued((q) => q.kind === "platform_gold" && q.purity === 18, (q) => Decimal.from(q.rial_per_gram ?? "0")),
    { nowMs, maxAgeSec: input.freshnessSec }
  );
  const gold24Summary = summarize(
    valued(
      (q) => (q.kind === "digital_gold" || q.kind === "gold_ref") && q.purity === 24,
      (q) => Decimal.from(q.rial_per_gram ?? "0")
    ),
    { nowMs, maxAgeSec: input.freshnessSec }
  );
  // Market-wide comparison view: everything converted to 18k-equivalent/gram.
  const comparisonSummary = summarize(
    valued(PURCHASABLE_PRED, (q) => to18Equivalent(Decimal.from(q.rial_per_gram ?? "0"), q.purity)),
    { nowMs, maxAgeSec: input.freshnessSec }
  );

  const toGoldAgg = (s: ReturnType<typeof summarize>, minSources = 3): GoldAggregate => ({
    avg_rial_per_gram: s.avg.toString(),
    median_rial_per_gram: s.median.toString(),
    min_rial_per_gram: s.min.toString(),
    max_rial_per_gram: s.max.toString(),
    valid_count: s.valid.length,
    total_count: s.valid.length + s.excluded.length,
    excluded: s.excluded,
    warning:
      s.valid.length === 0
        ? "هیچ منبع معتبری برای میانگین موجود نیست"
        : s.valid.length < minSources
          ? `میانگین بر اساس ${s.valid.length} منبع محاسبه شده است - کمتر از حد معمول`
          : undefined,
  });

  const gold18 = toGoldAgg(gold18Summary);
  const gold24 = toGoldAgg(gold24Summary);
  const comparison18 = toGoldAgg(comparisonSummary);

  // ---------- global ounce ----------
  const allQuotes = Object.values(state.quotes);
  const xautRows: XautQuote[] = allQuotes
    .filter((q) => q.kind === "global_xaut" || q.kind === "global_paxg" || q.kind === "global_ref")
    .map((q) => {
      const def = defById.get(q.def_id ?? q.source_id.split("#")[0]);
      const fresh = isFresh(Date.parse(q.fetched_at), nowMs, input.freshnessSec);
      return {
        ...q,
        exchange: def?.platform_name ?? q.source_id,
        token: q.kind === "global_paxg" ? ("PAXG" as const) : ("XAUT" as const),
        currency: q.raw_currency === "USD" ? ("USD" as const) : ("USDT" as const),
        price_usdt_per_ozt: q.usdt_per_ozt ?? "0",
        status: fresh ? ("ok" as const) : ("stale" as const),
        in_average: fresh && q.kind === "global_xaut",
        excluded_reason:
          !fresh
            ? `stale > ${input.freshnessSec}s`
            : q.kind === "global_paxg"
              ? "reference token (PAXG) - excluded from XAUT average"
              : q.kind === "global_ref"
                ? "USD-denominated reference market"
                : q.excluded_reason,
      };
    });
  const xautSummary = summarize(
    xautRows
      .filter((q) => q.in_average)
      .map((q) => ({ source_id: q.source_id, value: Decimal.from(q.price_usdt_per_ozt), fetched_at_ms: Date.parse(q.fetched_at) })),
    { nowMs, maxAgeSec: input.freshnessSec }
  );

  // ---------- usdt ----------
  const usdtRows: UsdtQuote[] = allQuotes
    .filter((q) => q.kind === "usdt")
    .map((q) => {
      const def = defById.get(q.def_id ?? q.source_id.split("#")[0]);
      const fresh = isFresh(Date.parse(q.fetched_at), nowMs, input.freshnessSec);
      return {
        ...q,
        exchange: def?.platform_name ?? q.source_id,
        irr_per_usdt: q.irr_per_usdt ?? "0",
        status: fresh ? ("ok" as const) : ("stale" as const),
        in_average: fresh,
        excluded_reason: fresh ? q.excluded_reason : `stale > ${input.freshnessSec}s`,
      };
    });
  const usdtSummary = summarize(
    usdtRows
      .filter((q) => q.in_average)
      .map((q) => ({ source_id: q.source_id, value: Decimal.from(q.irr_per_usdt), fetched_at_ms: Date.parse(q.fetched_at) })),
    { nowMs, maxAgeSec: input.freshnessSec }
  );

  // ---------- theoretical ----------
  let theoretical: TheoreticalPrices;
  if (xautSummary.valid.length > 0 && usdtSummary.valid.length > 0) {
    const g18 = gold18PerGramIRR(xautSummary.avg, usdtSummary.avg);
    const g24 = gold24PerGramIRR(xautSummary.avg, usdtSummary.avg);
    let pct = "0";
    if (comparisonSummary.valid.length > 0 && comparisonSummary.avg.isPositive()) {
      pct = diffPercent(comparisonSummary.avg, g18).toFixed(2);
    }
    theoretical = {
      gold18_irr_per_gram: g18.toString(),
      gold24_irr_per_gram: g24.toString(),
      domestic_minus_global_pct: pct,
      note:
        "مقایسه نظری: کارمزد، مالیات، حباب و تفاوت قراردادها می‌تواند این اختلاف را توضیح دهد و این عدد لزوماً قیمت قابل معامله نیست.",
    };
  } else {
    theoretical = {
      gold18_irr_per_gram: "0",
      gold24_irr_per_gram: "0",
      domestic_minus_global_pct: "0",
      note: "داده کافی برای محاسبه قیمت نظری وجود ندارد (XAUT یا USDT نامعتبر است).",
    };
  }

  // ---------- sources ----------
  const sources = REGISTRY.map((def) => {
    const persisted = state.health[def.source_id];
    const h: SourceHealth = !def.enabled
      ? { ...(persisted ?? { source_id: def.source_id, consecutive_failures: 0 }), status: "disabled" }
      : input.cycleHealths?.get(def.source_id) ??
        persisted ?? {
          source_id: def.source_id,
          status: "failed",
          consecutive_failures: 0,
        };
    return { ...def, health: h };
  });

  // ---------- update prev prices (after computing changes) ----------
  for (const row of platformRows) {
    const c = canonicalOf(row);
    if (c && row.status === "ok") state.prev_prices[row.source_id] = { price: c, at: row.fetched_at };
  }

  const snapshot: Snapshot = {
    meta: {
      app_name: APP_NAME,
      version: SNAPSHOT_VERSION,
      generated_at: new Date(nowMs).toISOString(),
      server_time: new Date(nowMs).toISOString(),
      next_cycle_at: new Date(nowMs + input.updateIntervalSec * 1000).toISOString(),
      cycle_duration_ms: input.cycleDurationMs,
      freshness_sec: input.freshnessSec,
      update_interval_sec: input.updateIntervalSec,
      storage: input.storageBackend,
    },
    gold18,
    gold24,
    comparison18,
    platforms: platformRows,
    xaut: {
      quotes: xautRows,
      avg_usd_per_ozt: xautSummary.avg.toString(),
      median_usd_per_ozt: xautSummary.median.toString(),
      min_usd_per_ozt: xautSummary.min.toString(),
      max_usd_per_ozt: xautSummary.max.toString(),
      valid_count: xautSummary.valid.length,
      total_count: xautSummary.valid.length + xautSummary.excluded.length,
      excluded: xautSummary.excluded,
      warning:
        xautSummary.valid.length === 0
          ? "هیچ صرافی معتبری برای انس جهانی پاسخ نداده است"
          : xautSummary.valid.length < 3
            ? `میانگین انس از ${xautSummary.valid.length} صرافی محاسبه شده است`
            : undefined,
    },
    usdt: {
      quotes: usdtRows,
      avg_irr_per_usdt: usdtSummary.avg.toString(),
      median_irr_per_usdt: usdtSummary.median.toString(),
      min_irr_per_usdt: usdtSummary.min.toString(),
      max_irr_per_usdt: usdtSummary.max.toString(),
      valid_count: usdtSummary.valid.length,
      total_count: usdtSummary.valid.length + usdtSummary.excluded.length,
      excluded: usdtSummary.excluded,
      warning:
        usdtSummary.valid.length === 0
          ? "هیچ منبع معتبری برای قیمت تتر موجود نیست"
          : usdtSummary.valid.length < 3
            ? `میانگین تتر از ${usdtSummary.valid.length} منبع محاسبه شده است`
            : undefined,
    },
    theoretical,
    sources,
    usage: state.usage,
  };

  return { snapshot, state };
}

export { toKarat, to18Equivalent };
