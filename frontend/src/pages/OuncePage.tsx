import type { Snapshot, DigitMode, XautQuote } from "../types";
import { DataTable, type Column } from "../components/DataTable";
import { StatsBar } from "../components/StatsBar";
import { StatusDot } from "../components/cells";
import { formatUsd, formatPercent, formatRelative } from "../services/format";

export function OuncePage({ snapshot, mode }: { snapshot: Snapshot; mode: DigitMode }) {
  const cols: Array<Column<XautQuote>> = [
    { key: "ex", label: "صرافی", render: (r) => <span className="platform-name">{r.exchange}</span>, sortValue: (r) => r.exchange },
    { key: "token", label: "توکن", render: (r) => <span className={`badge ${r.token === "XAUT" ? "" : "badge-muted"}`}>{r.token}</span>, sortValue: (r) => r.token, className: "center" },
    {
      key: "price",
      label: "قیمت (دلار/اونس)",
      className: "num",
      render: (r) => <span className="price-cell">{formatUsd(r.price_usdt_per_ozt, mode)}</span>,
      sortValue: (r) => Number(r.price_usdt_per_ozt),
    },
    {
      key: "spread",
      label: "اسپرد",
      className: "num muted",
      render: (r) => (r.spread_pct ? formatPercent(r.spread_pct, mode, 3) : "—"),
      sortValue: (r) => Number(r.spread_pct ?? 0),
    },
    {
      key: "vol",
      label: "حجم ۲۴ساعت (توکن)",
      className: "num muted",
      render: (r) => (r.volume ? Number(r.volume).toLocaleString("en-US", { maximumFractionDigits: 0 }) : "—"),
      sortValue: (r) => Number(r.volume ?? 0),
    },
    { key: "time", label: "آخرین دریافت", render: (r) => <span className="time-cell">{formatRelative(r.fetched_at, mode, Date.now())}</span>, sortValue: (r) => Date.parse(r.fetched_at) },
    {
      key: "status",
      label: "وضعیت",
      render: (r) => (
        <span className="status-cell" title={r.excluded_reason}>
          <span className={`dot ${r.status === "ok" ? "dot-ok" : "dot-stale"}`} />
          {r.in_average ? "در میانگین" : "مرجع"}
        </span>
      ),
      sortValue: (r) => (r.in_average ? 0 : 1),
    },
  ];

  return (
    <section>
      <StatsBar xaut={snapshot.xaut} mode={mode} />
      <p className="hint muted small">میانگین فقط از بازارهای واقعی XAUT/USDT محاسبه می‌شود؛ PAXG و بازار دلاری صرفاً مرجع هستند.</p>
      <DataTable rows={snapshot.xaut.quotes} columns={cols} rowKey={(r) => r.source_id} initialSortKey="price" emptyText="هیچ صرافی جهانی در دسترس نیست" />
      {snapshot.xaut.excluded.length > 0 && (
        <details className="excluded-box">
          <summary>حذف‌شده‌ها با دلیل ({snapshot.xaut.excluded.length})</summary>
          <ul>
            {snapshot.xaut.excluded.map((e) => (
              <li key={e.source_id}>
                <strong>{e.source_id}</strong>: {e.reason} ({Number(e.value).toLocaleString("en-US")})
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
