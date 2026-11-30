import type { Snapshot, DigitMode, UsdtQuote } from "../types";
import { DataTable, type Column } from "../components/DataTable";
import { StatsBar } from "../components/StatsBar";
import { formatRial, formatRelative, formatAmount } from "../services/format";

export function TetherPage({ snapshot, mode }: { snapshot: Snapshot; mode: DigitMode }) {
  const cols: Array<Column<UsdtQuote>> = [
    { key: "ex", label: "صرافی", render: (r) => <span className="platform-name">{r.exchange}</span>, sortValue: (r) => r.exchange },
    {
      key: "price",
      label: "قیمت هر تتر (ریال)",
      className: "num",
      render: (r) => <span className="price-cell">{formatRial(r.irr_per_usdt, mode)}</span>,
      sortValue: (r) => Number(r.irr_per_usdt),
    },
    {
      key: "raw",
      label: "قیمت خام منبع",
      className: "num muted",
      render: (r) => (
        <span title="در صورت تومانی بودن، ×۱۰ شده است">
          {formatAmount(r.raw_price, mode)} {r.raw_currency === "IRT" ? "تومان" : "ریال"}
        </span>
      ),
      sortValue: (r) => Number(r.raw_price),
    },
    { key: "time", label: "آخرین دریافت", render: (r) => <span className="time-cell">{formatRelative(r.fetched_at, mode, Date.now())}</span>, sortValue: (r) => Date.parse(r.fetched_at) },
    {
      key: "status",
      label: "وضعیت",
      render: (r) => (
        <span className="status-cell" title={r.excluded_reason}>
          <span className={`dot ${r.status === "ok" ? "dot-ok" : "dot-stale"}`} />
          {r.status === "ok" ? "فعال" : "قدیمی"}
        </span>
      ),
      sortValue: (r) => (r.status === "ok" ? 0 : 1),
    },
  ];

  return (
    <section>
      <StatsBar usdt={snapshot.usdt} mode={mode} />
      <p className="hint muted small">همه قیمت‌ها به ریال استاندارد شده‌اند (قیمت تومانی × ۱۰).</p>
      <DataTable rows={snapshot.usdt.quotes} columns={cols} rowKey={(r) => r.source_id} initialSortKey="price" emptyText="هیچ منبع تتری در دسترس نیست" />
      {snapshot.usdt.excluded.length > 0 && (
        <details className="excluded-box">
          <summary>حذف‌شده‌ها با دلیل ({snapshot.usdt.excluded.length})</summary>
          <ul>
            {snapshot.usdt.excluded.map((e) => (
              <li key={e.source_id}>
                <strong>{e.source_id}</strong>: {e.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
