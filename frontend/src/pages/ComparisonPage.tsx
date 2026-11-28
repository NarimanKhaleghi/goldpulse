import { useMemo, useState } from "react";
import type { Snapshot, PlatformQuote, DigitMode } from "../types";
import { DataTable, type Column } from "../components/DataTable";
import { StatsBar } from "../components/StatsBar";
import { PlatformNameCell, PriceCell, ChangeCell, TimeCell, StatusDot, LinkCell } from "../components/cells";
import { formatRial } from "../services/format";

export function ComparisonPage({ snapshot, mode }: { snapshot: Snapshot; mode: DigitMode }) {
  const [q, setQ] = useState("");
  const [purity, setPurity] = useState<"all" | 18 | 24>("all");

  const purchasable = snapshot.platforms.filter((p) => p.kind !== "gold_ref");
  const fresh = purchasable.filter((p) => p.status === "ok" && p.rial_per_gram && p.rial_per_gram !== "0");
  const cheapest = fresh.length ? fresh.reduce((a, b) => (Number(a.rial_per_gram) < Number(b.rial_per_gram) ? a : b)) : null;
  const priciest = fresh.length ? fresh.reduce((a, b) => (Number(a.rial_per_gram) > Number(b.rial_per_gram) ? a : b)) : null;

  const rows = useMemo(() => {
    return snapshot.platforms.filter((p) => {
      if (purity !== "all" && p.purity !== purity) return false;
      if (q && !p.platform_name.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [snapshot.platforms, purity, q]);

  const cols: Array<Column<PlatformQuote>> = [
    { key: "name", label: "پلتفرم", render: (r) => <PlatformNameCell q={r} />, sortValue: (r) => r.platform_name },
    {
      key: "eq18",
      label: "معادل ۱۸ عیار (ریال/گرم)",
      className: "num",
      render: (r) => {
        const raw = Number(r.rial_per_gram ?? 0);
        const eq = r.purity === 24 ? raw * 0.75 : raw;
        return <PriceCell value={eq > 0 ? String(eq) : undefined} mode={mode} />;
      },
      sortValue: (r) => (r.purity === 24 ? Number(r.rial_per_gram ?? 0) * 0.75 : Number(r.rial_per_gram ?? 0)),
    },
    { key: "purity", label: "عیار اصلی", render: (r) => (r.purity === 18 ? "۱۸" : "۲۴"), sortValue: (r) => r.purity, className: "center" },
    { key: "change", label: "تغییر", className: "num", render: (r) => <ChangeCell pct={r.change_pct_vs_prev} mode={mode} />, sortValue: (r) => (r.change_pct_vs_prev ? Number(r.change_pct_vs_prev) : 0) },
    { key: "time", label: "آخرین دریافت", render: (r) => <TimeCell iso={r.fetched_at} mode={mode} nowMs={Date.now()} />, sortValue: (r) => Date.parse(r.fetched_at) },
    { key: "status", label: "وضعیت", render: (r) => <StatusDot status={r.status === "stale" ? "stale" : "ok"} mode={mode} />, sortValue: (r) => r.status },
    { key: "link", label: "لینک", render: (r) => <LinkCell q={r} /> },
  ];

  return (
    <section>
      <StatsBar
        agg={snapshot.comparison18}
        mode={mode}
        extra={
          <div className="chip">
            <span className="chip-label">ارزان‌ترین</span>
            <span className="chip-value good">{cheapest ? `${cheapest.platform_name} · ${formatRial(cheapest.rial_per_gram, mode)}` : "—"}</span>
          </div>
        }
      />
      <div className="filters">
        <input className="input" type="search" placeholder="جستجوی نام پلتفرم…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="filter-group">
          {(["all", 18, 24] as const).map((p) => (
            <button key={String(p)} className={`btn btn-chip ${purity === p ? "active" : ""}`} onClick={() => setPurity(p)}>
              {p === "all" ? "همه عیارها" : p === 18 ? "۱۸ عیار" : "۲۴ عیار"}
            </button>
          ))}
        </div>
      </div>
      <DataTable
        rows={rows}
        columns={cols}
        rowKey={(r) => r.source_id}
        initialSortKey="eq18"
        initialDir="asc"
        rowClass={(r) => {
          const cls: string[] = [];
          if (r.status === "stale") cls.push("row-stale");
          if (cheapest && r.source_id === cheapest.source_id) cls.push("row-cheap");
          if (priciest && r.source_id === priciest.source_id && cheapest?.source_id !== priciest.source_id) cls.push("row-expensive");
          return cls.join(" ");
        }}
        emptyText="با این فیلترها پلتفرمی پیدا نشد"
      />
      <p className="hint muted small">
        همه قیمت‌ها به «معادل ۱۸ عیار در هر گرم» استاندارد شده‌اند (قیمت ۲۴ عیار × ۰٫۷۵). ردیف‌های سبز ارزان‌ترین و قرمز گران‌ترین بازار هستند.
      </p>
    </section>
  );
}
