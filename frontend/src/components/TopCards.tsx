import type { Snapshot } from "../types";
import { formatRial, formatUsd, formatPercent, formatRelative, type DigitMode } from "../services/format";

interface Props {
  snapshot: Snapshot;
  mode: DigitMode;
  nowMs: number;
}

/** The three headline cards pinned above the dashboard (spec section 8). */
export function TopCards({ snapshot, mode, nowMs }: Props) {
  const xautAvg = snapshot.xaut.valid_count > 0 ? formatUsd(snapshot.xaut.avg_usd_per_ozt, mode) : "—";
  const domestic = snapshot.gold18.valid_count > 0 ? formatRial(snapshot.gold18.avg_rial_per_gram, mode) : "—";
  const theo = snapshot.theoretical.gold18_irr_per_gram;
  const theoNum = Number(theo);
  const diffPct = snapshot.theoretical.domestic_minus_global_pct;
  const diffNum = Number(diffPct);
  const hasDiff = Number.isFinite(diffNum) && theoNum > 0 && snapshot.comparison18.valid_count > 0;

  return (
    <div className="top-cards">
      <div className="card stat-card">
        <div className="stat-label">میانگین انس جهانی (XAUT/USDT)</div>
        <div className="stat-value">{xautAvg}</div>
        <div className="stat-sub">
          دلار به ازای هر اونس تروا · {snapshot.xaut.valid_count} صرافی معتبر
          {snapshot.xaut.warning && <span className="warn-chip">⚠ {snapshot.xaut.warning}</span>}
        </div>
      </div>

      <div className="card stat-card">
        <div className="stat-label">میانگین طلای ۱۸ عیار بازار ایران</div>
        <div className="stat-value">
          {domestic} <span className="unit">ریال/گرم</span>
        </div>
        <div className="stat-sub">
          فروش پلتفرم‌ها · {snapshot.gold18.valid_count} منبع معتبر
          {snapshot.gold18.warning && <span className="warn-chip">⚠ {snapshot.gold18.warning}</span>}
        </div>
      </div>

      <div className="card stat-card">
        <div className="stat-label">قیمت نظری جهانی طلای ۱۸ عیار</div>
        <div className="stat-value">
          {theoNum > 0 ? formatRial(theo, mode) : "—"} <span className="unit">ریال/گرم</span>
        </div>
        <div className="stat-sub">
          {hasDiff ? (
            <span className={diffNum >= 0 ? "diff-badge premium" : "diff-badge discount"}>
              {diffNum >= 0 ? "▲ حباب داخلی" : "▼ تخفیف داخلی"} {formatPercent(diffPct, mode)}
            </span>
          ) : (
            <span className="muted">داده کافی نیست</span>
          )}
          {" · "}
          <span className="muted" title={snapshot.theoretical.note}>
            مقایسه نظری
          </span>
        </div>
      </div>
    </div>
  );
}

export function LastUpdated({ snapshot, mode, nowMs }: { snapshot: Snapshot; mode: DigitMode; nowMs: number }) {
  return (
    <div className="last-updated muted">
      آخرین انتشار: {formatRelative(snapshot.meta.generated_at, mode, nowMs)} ·
      منابع سالم: {snapshot.sources.filter((s) => s.health.status === "ok").length}/{snapshot.sources.filter((s) => s.enabled).length} ·
      نسخه اسنپ‌شات: {snapshot.meta.version}
    </div>
  );
}
