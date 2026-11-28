import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot } from "../types";
import { fetchSnapshot, cachedSnapshot } from "../services/api";

export type FeedState = "loading" | "live" | "cached" | "error" | "no-api";

export interface SnapshotFeed {
  snapshot: Snapshot | null;
  state: FeedState;
  error?: string;
  /** ms between the last successful fetch and now, for freshness display */
  lastFetchAt: number | null;
  refresh: () => void;
}

const POLL_MS = 25_000;
const MIN_REFRESH_GAP = 12_000;

export function useSnapshot(baseUrl: string, enabled = true): SnapshotFeed {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => cachedSnapshot());
  const [state, setState] = useState<FeedState>("loading");
  const [error, setError] = useState<string | undefined>();
  const [lastFetchAt, setLastFetchAt] = useState<number | null>(null);
  const busyUntil = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const doFetch = useCallback(async () => {
    if (!enabledRef.current) return;
    const now = Date.now();
    if (now < busyUntil.current) return;
    busyUntil.current = now + MIN_REFRESH_GAP;
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    const r = await fetchSnapshot(baseUrlRef.current, ac.signal);
    if (ac.signal.aborted) return;
    if (r.snapshot) {
      setSnapshot(r.snapshot);
      setLastFetchAt(Date.now());
      setState(r.fromCache ? (r.error ? "cached" : "cached") : "live");
      setError(r.fromCache ? r.error : undefined);
      if (!r.fromCache) setError(undefined);
    } else {
      setState((prev) => (prev === "loading" ? "no-api" : "error"));
      setError(r.error ?? "unknown error");
    }
  }, []);

  // initial + interval polling (light: edge-cached responses only)
  useEffect(() => {
    if (!enabled) return undefined;
    setState((s) => (s === "loading" ? "loading" : s));
    void doFetch();
    const t = setInterval(() => void doFetch(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void doFetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      controller.current?.abort();
    };
  }, [doFetch, enabled]);

  // when the base URL changes (config loaded), refetch immediately even if the
  // initial same-origin probe just failed (otherwise the error banner sticks
  // until the next poll).
  useEffect(() => {
    if (enabled) {
      busyUntil.current = 0;
      void doFetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseUrl, enabled]);

  return { snapshot, state, error, lastFetchAt, refresh: () => void doFetch() };
}
