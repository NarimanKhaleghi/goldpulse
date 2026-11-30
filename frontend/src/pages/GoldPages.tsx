import type { Snapshot, DigitMode } from "../types";
import { DataTable, type Column } from "../components/DataTable";
import { StatsBar } from "../components/StatsBar";
import { PlatformNameCell, PriceCell, ChangeCell, TimeCell, StatusDot, LinkCell, type SrcStatus } from "../components/cells";
import type { PlatformQuote } from "../types";
import { formatAmount } from "../services/format";

const now = () => Date.now();

export function platformColumns(mode: DigitMode, showRaw: boolean): Array<Column<PlatformQuote>> {
  const cols: Array<Column<PlatformQuote>> = [
    {
      key: "name",
      label: "پلتفرم",
      render: (q) => <PlatformNameCell q={q} />,
      sortValue: (q) => q.platform_name,
    },
    {
      key: "price",
      label: "قیمت هر گرم (ریال)",
      className: "num",
      render: (q) => <PriceCell value={q.rial_per_gram} mode={mode} />,
      sortValue: (q) => Number(q.rial_per_gram ?? 0),
    },
  ];
  if (showRaw) {
    cols.push({
      key: "raw",
      label: "قیمت خام منبع",
      className: "num muted",
      render: (q) => (
        <span title={`واحد: ${unitFa(q.raw_unit)} · ارز: ${q.raw_currency}`}>
          {formatAmount(q.raw_price, mode)} {unitFa(q.raw_unit)}
        </span>
      ),
      sortValue: (q) => Number(q.raw_price),
    });
  }
  cols.push(
    {
      key: "change",
      label: "تغییر",
      className: "num",
      render: (q) => <ChangeCell pct={q.change_pct_vs_prev} mode={mode} />,
      sortValue: (q) => (q.change_pct_vs_prev ? Number(q.change_pct_vs_prev) : 0),
    },
    {
      key: "time",
      label: "آخرین دریافت",
      render: (q) => <TimeCell iso={q.fetched_at} mode={mode} nowMs={now()} />,
      sortValue: (q) => Date.parse(q.fetched_at),
    },
    {
      key: "status",
      label: "وضعیت",
      render: (q) => <StatusDot status={rowStatus(q)} mode={mode} />,
      sortValue: (q) => rowStatus(q),
    },
    {
      key: "link",
      label: "لینک",
      render: (q) => <LinkCell q={q} />,
    }
  );
  return cols;
}

export function rowStatus(q: PlatformQuote): SrcStatus {
  return q.status === "stale" ? "stale" : "ok";
}

function unitFa(u: string): string {
  return u === "gram" ? "گرم" : u === "milligram" ? "میلی‌گرم" : u === "misqal" ? "مثقال" : "اونس";
}

export function PlatformTable({ rows, mode }: { rows: PlatformQuote[]; mode: DigitMode }) {
  return <DataTable rows={rows} columns={platformColumns(mode, true)} rowKey={(q) => q.source_id} rowClass={(q) => (q.status === "stale" ? "row-stale" : "")} emptyText="هیچ پلتفرم فعالی برای این عیار پاسخ نداده است" />;
}

export function Gold18Page({ snapshot, mode }: { snapshot: Snapshot; mode: DigitMode }) {
  const rows = snapshot.platforms.filter((q) => q.kind === "platform_gold" && q.purity === 18);
  return (
    <section>
      <StatsBar agg={snapshot.gold18} mode={mode} />
      <PlatformTable rows={rows} mode={mode} />
    </section>
  );
}

export function Gold24Page({ snapshot, mode }: { snapshot: Snapshot; mode: DigitMode }) {
  const rows = snapshot.platforms.filter(
    (q) => (q.kind === "digital_gold" || q.kind === "gold_ref") && q.purity === 24
  );
  return (
    <section>
      <StatsBar agg={snapshot.gold24} mode={mode} />
      <p className="hint muted small">
        طلای ۲۴ عیار: قیمت‌های مرجع بازار (TGJU/طلاین) و طلای دیجیتال پشتوانه‌دار (XAUT/PAXG)؛ همه به ریال هر گرم استاندارد شده‌اند.
      </p>
      <PlatformTable rows={rows} mode={mode} />
    </section>
  );
}
