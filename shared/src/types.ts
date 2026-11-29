/**
 * GoldPulse shared data model.
 * All monetary amounts are serialized as exact decimal STRINGS to avoid
 * floating point drift (see worker/src/calculations/decimal.ts).
 */

export type ISO = string; // ISO-8601 UTC timestamp

export type SourceKind =
  | "global_xaut" // XAUT/USDT spot market (global ounce, USDT denominated)
  | "global_paxg" // PAXG/USDT spot market (reference token, 1 ozt)
  | "global_ref" // XAUT/USD style reference market
  | "digital_gold" // Iranian exchange market: gold token price in IRT/IRR per ozt
  | "usdt" // USDT price in Iran (IRT/IRR)
  | "platform_gold" // Iranian online gold platform sell price
  | "gold_ref"; // Iranian market reference price (18k/24k/misqal)

export type Purity = 18 | 24;
export type WeightUnit = "gram" | "milligram" | "misqal" | "ozt";
export type Currency = "IRR" | "IRT" | "USD" | "USDT";
export type PriceType = "sell" | "buy" | "last" | "mid" | "reference";

/** Static registry entry for one source (mirrors SOURCES.md). */
export interface SourceMeta {
  source_id: string;
  platform_name: string;
  website_url: string;
  price_page_url: string;
  logo_url?: string;
  acquisition_method: "json_api" | "html_ssr";
  asset_type: SourceKind;
  purity?: Purity;
  weight_unit: WeightUnit;
  currency: Currency;
  price_type: PriceType;
  /** Transparent note about what exactly the quoted number represents. */
  price_basis_note?: string;
  enabled: boolean;
  update_interval_sec: number;
  timeout_ms: number;
  /** Max attempts per cycle (initial + retries). */
  attempts: number;
  /** Sanity bounds on the normalized value (Rial/gram for gold, IRR/USDT, USDT/ozt). */
  sanity: { min: string; max: string };
}

export interface SourceError {
  code: string;
  message: string;
  timestamp: ISO;
  attempts: number;
  duration_ms: number;
}

export interface SourceHealth {
  source_id: string;
  status: "ok" | "stale" | "degraded" | "failed" | "skipped" | "disabled";
  last_success_at?: ISO;
  last_failure_at?: ISO;
  last_error?: SourceError;
  latency_ms?: number;
  consecutive_failures: number;
}

/** One successfully parsed + normalized quote of any kind. */
export interface NormalizedQuote {
  source_id: string;
  /** registry source that produced this quote (for multi-quote sources). */
  def_id?: string;
  kind: SourceKind;
  /** effective purity resolved from registry defaults + per-quote overrides. */
  purity?: Purity;
  kind_fallback?: never;
  fetched_at: ISO;
  source_updated_at?: ISO;
  validated_at: ISO;
  latency_ms: number;
  status: "ok" | "stale";
  /** Exact decimal string in the source's own unit/currency. */
  raw_price: string;
  raw_currency: Currency;
  raw_unit: WeightUnit;
  /** Normalized canonical values (only the relevant one is set). */
  rial_per_gram?: string; // gold kinds
  usdt_per_ozt?: string; // global_xaut / global_paxg / global_ref
  irr_per_usdt?: string; // usdt kind
  buy_rial_per_gram?: string; // when the platform also publishes a buy price
  bid?: string;
  ask?: string;
  spread_pct?: string;
  volume?: string;
  in_average: boolean;
  excluded_reason?: string;
}

export interface PlatformQuote extends NormalizedQuote {
  platform_name: string;
  purity: Purity;
  logo_url?: string;
  link: string;
  /** % change vs the previous successful cycle (exact decimal string). */
  change_pct_vs_prev?: string;
  price_basis_note?: string;
  /** what the quoted number represents (sell/buy/last/reference) */
  price_type: PriceType;
}

export interface ExcludedItem {
  source_id: string;
  value: string;
  reason: string;
}

export interface GoldAggregate {
  avg_rial_per_gram: string;
  median_rial_per_gram: string;
  min_rial_per_gram: string;
  max_rial_per_gram: string;
  valid_count: number;
  total_count: number;
  excluded: ExcludedItem[];
  warning?: string;
}

export interface XautQuote extends NormalizedQuote {
  exchange: string;
  token: "XAUT" | "PAXG";
  currency: "USDT" | "USD";
  price_usdt_per_ozt: string;
}

export interface XautAggregate {
  quotes: XautQuote[];
  avg_usd_per_ozt: string;
  median_usd_per_ozt: string;
  min_usd_per_ozt: string;
  max_usd_per_ozt: string;
  valid_count: number;
  total_count: number;
  excluded: ExcludedItem[];
  warning?: string;
}

export interface UsdtQuote extends NormalizedQuote {
  exchange: string;
  irr_per_usdt: string;
}

export interface UsdtAggregate {
  quotes: UsdtQuote[];
  avg_irr_per_usdt: string;
  median_irr_per_usdt: string;
  min_irr_per_usdt: string;
  max_irr_per_usdt: string;
  valid_count: number;
  total_count: number;
  excluded: ExcludedItem[];
  warning?: string;
}

export interface SnapshotMeta {
  app_name: string;
  version: number;
  generated_at: ISO;
  server_time: ISO;
  next_cycle_at: ISO;
  cycle_duration_ms: number;
  freshness_sec: number;
  update_interval_sec: number;
  /** Storage backend serving this snapshot (diagnostics). */
  storage?: "durable_object" | "kv" | "none";
}

export interface UsageStats {
  date: string; // YYYY-MM-DD (UTC)
  cron_runs: number;
  external_requests: number;
  successes: number;
  failures: number;
}

export interface TheoreticalPrices {
  /** (avg XAUT/USDT / 31.1034768) * avg USDT/IRR * 0.75  -> IRR per gram 18k */
  gold18_irr_per_gram: string;
  /** same with factor 1 -> IRR per gram 24k */
  gold24_irr_per_gram: string;
  /** (domestic_avg_18 - theoretical18) / theoretical18 * 100 */
  domestic_minus_global_pct: string;
  note: string;
}

export interface Snapshot {
  meta: SnapshotMeta;
  gold18: GoldAggregate;
  gold24: GoldAggregate;
  /** Market-wide 18k-equivalent per gram (24k quotes converted). */
  comparison18: GoldAggregate;
  platforms: PlatformQuote[];
  xaut: XautAggregate;
  usdt: UsdtAggregate;
  theoretical: TheoreticalPrices;
  sources: Array<SourceMeta & { health: SourceHealth }>;
  usage: UsageStats;
}

/** Runtime collector state persisted in the storage layer. */
export interface CollectorState {
  /** per source: last attempt epoch ms (attempted, success or not). */
  last_attempt_at: Record<string, number>;
  /** per quote key: last known normalized quote (carried across cycles). */
  quotes: Record<string, NormalizedQuote>;
  /** per quote key: canonical value published in the previous snapshot. */
  prev_prices: Record<string, { price: string; at: ISO }>;
  /** persistent health per registry source. */
  health: Record<string, SourceHealth>;
  breaker: Record<string, { open_until: number; consecutive_failures: number; half_open: boolean }>;
  usage: UsageStats;
  last_cycle?: { cycle_id: string; started_at: ISO; finished_at?: ISO; duration_ms?: number };
}
