/**
 * Registry source definition types.
 */
import type { SourceMeta } from "../../../shared/src/types.ts";

/** One parseable quote coming out of a source. */
export interface ParsedPrice {
  /** Key used for per-quote bookkeeping (defaults to the registry source_id). */
  key?: string;
  /** Exact decimal string in the source unit/currency. */
  price: string;
  bid?: string;
  ask?: string;
  /** Optional per-quote overrides of the registry asset fields. */
  overrides?: Partial<
    Pick<SourceMeta, "asset_type" | "purity" | "weight_unit" | "currency" | "price_type" | "sanity">
  >;
  /** ISO timestamp of the price as reported by the source, when available. */
  source_updated_at?: string;
  volume?: string;
}

export interface ParseResult {
  quotes: ParsedPrice[];
}

export interface SourceDef extends SourceMeta {
  /** Relative URL weight for docs; informational. */
  notes?: string;
  /** Last date this source was manually verified (YYYY-MM-DD). */
  verified_at?: string;
  /** Build the outbound request. */
  request: {
    url: string;
    headers?: Record<string, string>;
    method?: "GET" | "POST";
    body?: string;
  };
  /** Parse a (already size-capped) response body into quotes. Throws ParseError. */
  parse: (body: string) => ParseResult;
  /** Max response bytes accepted for this source. */
  max_bytes: number;
}
