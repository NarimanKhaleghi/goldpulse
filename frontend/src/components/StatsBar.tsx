import type { GoldAggregate, XautAggregate, UsdtAggregate } from "../types";
import { formatRial, formatUsd, formatAmount, type DigitMode } from "../services/format";

interface Props {
  agg?: GoldAggregate | null;
  xaut?: XautAggregate;
  usdt?: UsdtAggregate;
  mode: DigitMode;
  extra?: React.ReactNode;
}

/** Stat chips above each table (میانگین، کمترین، بیشترین، تعداد منابع). */
export function StatsBar({ agg, xaut, usdt, mode, extra }: Props) {
  return (
    <div className="stats-bar">
      {agg && (
        <>
          <Chip label="میانگین" value={formatRial(agg.avg_rial_per_gram, mode) + " ریال"} strong />
          <Chip label="میانه" value={formatRial(agg.median_rial_per_gram, mode) + " ریال"} />
          <Chip label="کمترین" value={formatRial(agg.min_rial_per_gram, mode) + " ریال"} tone="good" />
          <Chip label="بیشترین" value={formatRial(agg.max_rial_per_gram, mode) + " ریال"} tone="bad" />
          <Chip label="منابع معتبر" value={formatAmount(agg.valid_count, mode)} />
          <Chip label="منابع نامعتبر" value={formatAmount(agg.total_count - agg.valid_count, mode)} />
          {agg.warning && <span className="warn-chip">⚠ {agg.warning}</span>}
        </>
      )}
      {xaut && (
        <>
          <Chip label="میانگین" value={formatUsd(xaut.avg_usd_per_ozt, mode) + " $"} strong />
          <Chip label="میانه" value={formatUsd(xaut.median_usd_per_ozt, mode) + " $"} />
          <Chip label="کمترین" value={formatUsd(xaut.min_usd_per_ozt, mode) + " $"} tone="good" />
          <Chip label="بیشترین" value={formatUsd(xaut.max_usd_per_ozt, mode) + " $"} tone="bad" />
          <Chip label="صرافی معتبر" value={formatAmount(xaut.valid_count, mode)} />
          {xaut.warning && <span className="warn-chip">⚠ {xaut.warning}</span>}
        </>
      )}
      {usdt && (
        <>
          <Chip label="میانگین" value={formatRial(usdt.avg_irr_per_usdt, mode) + " ریال"} strong />
          <Chip label="کمترین" value={formatRial(usdt.min_irr_per_usdt, mode) + " ریال"} tone="good" />
          <Chip label="بیشترین" value={formatRial(usdt.max_irr_per_usdt, mode) + " ریال"} tone="bad" />
          <Chip label="منابع معتبر" value={formatAmount(usdt.valid_count, mode)} />
          {usdt.warning && <span className="warn-chip">⚠ {usdt.warning}</span>}
        </>
      )}
      {extra}
    </div>
  );
}

function Chip({ label, value, tone, strong }: { label: string; value: string; tone?: "good" | "bad"; strong?: boolean }) {
  return (
    <div className={`chip ${tone ?? ""} ${strong ? "chip-strong" : ""}`}>
      <span className="chip-label">{label}</span>
      <span className="chip-value">{value}</span>
    </div>
  );
}
