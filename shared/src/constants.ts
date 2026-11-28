/**
 * GoldPulse shared constants.
 *
 * RENAME GUIDE: the project name lives ONLY here (APP_NAME / APP_NAME_FA)
 * plus these places: root package.json "name", worker/wrangler.toml "name",
 * frontend/package.json "name", frontend vite.config.ts manifest name,
 * frontend/index.html <title>. See docs/DATA-SOURCES.md > Renaming the app.
 */

export const APP_NAME = "GoldPulse";
export const APP_NAME_FA = "گلدپالس";
export const APP_TAGLINE_FA = "مانیتورینگ لحظه‌ای بازار آنلاین طلای ایران";
export const AUTHOR_FA = "نریمان خالقی";
export const AUTHOR_EN = "Nariman Khaleghi";

/** One troy ounce of gold = exactly 31.1034768 grams. */
export const TROY_OUNCE_GRAMS = "31.1034768";
/** Traditional Iranian misqal used for gold = 4.6083 grams. */
export const MISQAL_GRAMS = "4.6083";
/** 18k purity factor = 18/24 = 0.75 exactly. */
export const PURITY_18 = "0.75";
export const PURITY_24 = "1";

/** Cron cadence of the collector (seconds). Cloudflare cron: "* * * * *". */
export const UPDATE_INTERVAL_SEC = 60;
/** A price older than this is "stale" and never enters live averages. */
export const DEFAULT_FRESHNESS_SEC = 180;
/** Warn on aggregates built from fewer than this many valid sources. */
export const MIN_SOURCES_WARNING = 3;

/** Snapshot schema version - bump on breaking changes. */
export const SNAPSHOT_VERSION = 1 as const;

export const APP_CONFIG = {
  appName: APP_NAME,
  appNameFa: APP_NAME_FA,
  taglineFa: APP_TAGLINE_FA,
  authorFa: AUTHOR_FA,
  authorEn: AUTHOR_EN,
  updateIntervalSec: UPDATE_INTERVAL_SEC,
  freshnessSec: DEFAULT_FRESHNESS_SEC,
  snapshotVersion: SNAPSHOT_VERSION,
} as const;
