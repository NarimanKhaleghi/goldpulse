import type { Snapshot } from "../types";

const LS_KEY = "gp-last-snapshot";
const ETAG_KEY = "gp-last-etag";

export interface SnapshotFetchResult {
  snapshot: Snapshot | null;
  fromCache: boolean;
  /** true when the server answered 304: our copy is still current. */
  notModified?: boolean;
  error?: string;
}

/**
 * Fetch the public snapshot. Never triggers any scraping: the Worker serves
 * a pre-computed, edge-cached document.
 *
 * When `etag` is supplied the request becomes conditional; a 304 costs the
 * user almost no bandwidth and lets the Worker skip re-serializing the body.
 */
export async function fetchSnapshot(
  baseUrl: string,
  signal?: AbortSignal,
  etag?: string | null
): Promise<SnapshotFetchResult> {
  const url = `${baseUrl || ""}/api/snapshot`;
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (etag) headers["if-none-match"] = etag;
    const res = await fetch(url, { signal, headers });
    if (res.status === 304) {
      return { snapshot: cachedSnapshot(), fromCache: true, notModified: true };
    }
    if (!res.ok) {
      const cached = cachedSnapshot();
      if (cached) return { snapshot: cached, fromCache: true, error: `HTTP ${res.status}` };
      return { snapshot: null, fromCache: false, error: `HTTP ${res.status}` };
    }
    const snap = (await res.json()) as Snapshot;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(snap));
      localStorage.setItem(ETAG_KEY, res.headers.get("etag") ?? "");
    } catch {
      /* storage full - non fatal */
    }
    return { snapshot: snap, fromCache: false };
  } catch (e) {
    const cached = cachedSnapshot();
    if (cached) return { snapshot: cached, fromCache: true, error: (e as Error).message };
    return { snapshot: null, fromCache: false, error: (e as Error).message };
  }
}

/** ETag of the stored snapshot, used for conditional polling. */
export function cachedEtag(): string | null {
  try {
    return localStorage.getItem(ETAG_KEY) || null;
  } catch {
    return null;
  }
}

export function cachedSnapshot(): Snapshot | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    return null;
  }
}
