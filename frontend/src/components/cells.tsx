import { formatRial, formatRelative, formatPercent, type DigitMode } from "../services/format";
import type { PlatformQuote } from "../types";

export type SrcStatus = "ok" | "stale" | "degraded" | "failed" | "skipped" | "disabled";

const LABELS: Record<SrcStatus, string> = {
  ok: "فعال",
  stale: "قدیمی",
  degraded: "نیمه‌فعال",
  failed: "خطا",
  skipped: "رد شده",
  disabled: "غیرفعال",
};

export function StatusDot({ status, error, latency, mode }: { status: SrcStatus; error?: string; latency?: number; mode: DigitMode }) {
  return (
    <span className="status-cell" title={error ?? (latency != null ? `${latency}ms` : undefined)}>
      <span className={`dot dot-${status}`} aria-hidden="true" />
      <span>{LABELS[status]}</span>
      {latency != null && <span className="muted small">· {formatPercent(String(latency / 1000), mode, 1).replace("٪", "s")}</span>}
      {error && <span className="muted small ellipsis">{error}</span>}
    </span>
  );
}

export function PriceCell({ value, mode, unit = "ریال" }: { value?: string; mode: DigitMode; unit?: string }) {
  if (!value || value === "0") return <span className="muted">—</span>;
  return (
    <span className="price-cell">
      {formatRial(value, mode)} <span className="unit">{unit}</span>
    </span>
  );
}

export function ChangeCell({ pct, mode }: { pct?: string; mode: DigitMode }) {
  if (pct === undefined) return <span className="muted">—</span>;
  const n = Number(pct);
  const cls = n > 0 ? "up" : n < 0 ? "down" : "flat";
  const arrow = n > 0 ? "▲" : n < 0 ? "▼" : "•";
  return (
    <span className={`change ${cls}`}>
      {arrow} {formatPercent(pct, mode)}
    </span>
  );
}

export function TimeCell({ iso, mode, nowMs }: { iso?: string; mode: DigitMode; nowMs: number }) {
  return (
    <span className="time-cell" title={iso}>
      {formatRelative(iso, mode, nowMs)}
    </span>
  );
}

export function PlatformNameCell({ q }: { q: PlatformQuote }) {
  return (
    <div className="platform-cell">
      <Avatar q={q} />
      <div className="platform-names">
        <span className="platform-name">{q.platform_name}</span>
        {q.price_basis_note && <span className="platform-basis muted" title={q.price_basis_note}>{basisShort(q)}</span>}
        <span className="muted small">{labelPurity(q.purity)}</span>
      </div>
    </div>
  );
}

function basisShort(q: PlatformQuote): string {
  if (q.price_type === "reference") return "مرجع";
  if (q.price_type === "sell") return "فروش به مشتری";
  if (q.price_type === "buy") return "خرید از مشتری";
  if (q.price_type === "last") return "آخرین قیمت";
  return q.price_type;
}

export function labelPurity(p: number): string {
  return p === 18 ? "۱۸ عیار" : "۲۴ عیار";
}

export function Avatar({ q }: { q: PlatformQuote }) {
  if (q.logo_url) {
    return (
      <img
        className="avatar"
        src={q.logo_url}
        alt=""
        loading="lazy"
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = "none";
          (e.target as HTMLImageElement).nextElementSibling?.removeAttribute("hidden");
        }}
      />
    );
  }
  return <span className="avatar avatar-letter">{q.platform_name.slice(0, 1)}</span>;
}

export function LinkCell({ q }: { q: PlatformQuote }) {
  if (!q.link) return <span className="muted">—</span>;
  return (
    <a className="btn btn-ghost btn-sm" href={q.link} target="_blank" rel="noopener noreferrer nofollow">
      مشاهده ↗
    </a>
  );
}
