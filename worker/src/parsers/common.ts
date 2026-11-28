/**
 * Parser toolkit shared by all sources.
 * Security rules:
 *  - Never eval / never parse HTML with a script-executing parser.
 *  - Always bound work: parse against strings already size-capped by the runner.
 *  - Convert Persian/Arabic digits before numeric parsing.
 */
import { normalizeNumericString } from "../calculations/decimal.ts";

export class ParseError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "ParseError";
  }
}

export const ERR = {
  EMPTY_BODY: "EMPTY_BODY",
  BAD_JSON: "BAD_JSON",
  NO_MATCH: "NO_MATCH",
  INVALID_NUMBER: "INVALID_NUMBER",
  UNEXPECTED_SHAPE: "UNEXPECTED_SHAPE",
} as const;

/** Convert Persian/Arabic digits to ASCII. */
export function fa2en(s: string): string {
  return normalizeNumericString(s).replace(/[^\d.,+\-]/g, (c) =>
    c === "٫" ? "." : c
  );
}

/** Parse a decimal string that may contain Persian digits and separators. */
export function parsePriceString(raw: string): string {
  const s = normalizeNumericString(raw);
  if (!/^\d+(\.\d+)?$/.test(s)) {
    throw new ParseError(ERR.INVALID_NUMBER, `cannot parse price from "${raw.slice(0, 64)}"`);
  }
  return s;
}

/** Extract the first numeric price matching any of the given regex patterns. */
export function firstMatch(body: string, patterns: RegExp[], group = 1): string {
  for (const re of patterns) {
    const m = re.exec(body);
    if (m) {
      const cap = m[group];
      if (cap != null) return parsePriceString(cap);
    }
  }
  throw new ParseError(ERR.NO_MATCH, "no price pattern matched");
}

/** Safe JSON.parse with a typed error. */
export function parseJson<T = unknown>(body: string): T {
  if (body.trim().length === 0) throw new ParseError(ERR.EMPTY_BODY, "empty response body");
  try {
    return JSON.parse(body) as T;
  } catch (e) {
    throw new ParseError(ERR.BAD_JSON, `invalid JSON: ${(e as Error).message.slice(0, 80)}`);
  }
}

/** Walk a JSON path like "result.list.0.lastPrice". */
export function jsonPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const seg of path.split(".")) {
    if (cur == null) throw new ParseError(ERR.UNEXPECTED_SHAPE, `path "${path}" broke at "${seg}"`);
    if (Array.isArray(cur)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) {
        throw new ParseError(ERR.UNEXPECTED_SHAPE, `array index "${seg}" out of range`);
      }
      cur = cur[idx];
      continue;
    }
    if (typeof cur === "object") {
      cur = (cur as Record<string, unknown>)[seg];
    } else {
      throw new ParseError(ERR.UNEXPECTED_SHAPE, `cannot descend into scalar at "${seg}"`);
    }
  }
  if (cur == null) throw new ParseError(ERR.UNEXPECTED_SHAPE, `path "${path}" resolved to null`);
  return cur;
}

/** Required string field via JSON path. */
export function jsonStr(obj: unknown, path: string): string {
  const v = jsonPath(obj, path);
  if (typeof v !== "string" && typeof v !== "number") {
    throw new ParseError(ERR.UNEXPECTED_SHAPE, `path "${path}" is not a string/number`);
  }
  return String(v);
}

/** Optional string field. */
export function jsonStrOpt(obj: unknown, path: string): string | undefined {
  try {
    const v = jsonPath(obj, path);
    return v == null ? undefined : String(v);
  } catch {
    return undefined;
  }
}

/** Find all `key:number` pairs inside an HTML-escaped JSON-ish blob. */
export function escapedJsonNumber(body: string, key: string): string | undefined {
  const re = new RegExp(`\\\\?"?${key}\\\\?"?\\\\?:\\\\?\\\\s*\\\\?(-?\\d+(?:\\.\\d+)?)`);
  const m = re.exec(body);
  return m ? m[1] : undefined;
}

/** Grab the first number appearing right after a text anchor. */
export function numberAfterAnchor(body: string, anchor: string, maxGap = 220): string {
  const idx = body.indexOf(anchor);
  if (idx < 0) throw new ParseError(ERR.NO_MATCH, `anchor not found: "${anchor}"`);
  const window = body.slice(idx + anchor.length, idx + anchor.length + maxGap);
  const m = /(\d[\d,٫.\u06F0-\u06F9]{7,})/.exec(window);
  if (!m) throw new ParseError(ERR.NO_MATCH, `no number after anchor "${anchor}"`);
  return parsePriceString(m[1]);
}
