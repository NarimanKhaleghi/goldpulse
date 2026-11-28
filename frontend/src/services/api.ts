import type { Snapshot } from "../types";

const LS_KEY = "gp-last-snapshot";

export interface SnapshotFetchResult {
  snapshot: Snapshot | null;
  fromCache: boolean;
  error?: string;
}

/**
 * Fetch the public snapshot. Never triggers any scraping: the Worker serves
 * a pre-computed, edge-cached document.
 */
export async function fetchSnapshot(baseUrl: string, signal?: AbortSignal): Promise<SnapshotFetchResult> {
  const url = `${baseUrl || ""}/api/snapshot`;
  try {
    const res = await fetch(url, { signal, headers: { accept: "application/json" } });
    if (res.status === 304) {
      return { snapshot: cachedSnapshot(), fromCache: true };
    }
    if (!res.ok) {
      const cached = cachedSnapshot();
      if (cached) return { snapshot: cached, fromCache: true, error: `HTTP ${res.status}` };
      return { snapshot: null, fromCache: false, error: `HTTP ${res.status}` };
    }
    const snap = (await res.json()) as Snapshot;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(snap));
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

export function cachedSnapshot(): Snapshot | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    return null;
  }
}
