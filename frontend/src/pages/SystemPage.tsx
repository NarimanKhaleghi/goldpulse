import type { Snapshot, DigitMode } from "../types";
import { DataTable, type Column } from "../components/DataTable";
import { StatusDot, type SrcStatus } from "../components/cells";
import { formatAmount, formatRelative, formatCountdown, digitsOf } from "../services/format";

interface SourceRow {
  id: string;
  name: string;
  method: string;
  interval: number;
  health: Snapshot["sources"][number]["health"];
  enabled: boolean;
  asset: string;
}

export function SystemPage({ snapshot, mode, nowMs }: { snapshot: Snapshot; mode: DigitMode; nowMs: number }) {
  const sources = snapshot.sources;
  const count = (s: SrcStatus) => sources.filter((x) => x.health.status === s).length;

  const rows: SourceRow[] = sources.map((s) => ({
    id: s.source_id,
    name: s.platform_name,
    method: s.acquisition_method === "json_api" ? "API" : "HTML",
    interval: s.update_interval_sec,
    health: s.health,
    enabled: s.enabled,
    asset: assetFa(s),
  }));

  const cols: Array<Column<SourceRow>> = [
    { key: "name", label: "منبع", render: (r) => <span className="platform-name">{r.name}</span>, sortValue: (r) => r.name },
    { key: "asset", label: "دارایی", render: (r) => r.asset, className: "center" },
    { key: "method", label: "روش", render: (r) => r.method, className: "center" },
    { key: "interval", label: "بازه (ثانیه)", render: (r) => formatAmount(r.interval, mode), className: "num", sortValue: (r) => r.interval },
    { key: "latency", label: "تأخیر", className: "num muted", render: (r) => (r.health.latency_ms != null ? `${formatAmount(r.health.latency_ms, mode)} ms` : "—"), sortValue: (r) => r.health.latency_ms ?? 0 },
    {
      key: "last_ok",
      label: "آخرین موفقیت",
      render: (r) => formatRelative(r.health.last_success_at, mode, nowMs),
      sortValue: (r) => (r.health.last_success_at ? Date.parse(r.health.last_success_at) : 0),
    },
    {
      key: "error",
      label: "آخرین خطا",
      render: (r) =>
        r.health.last_error ? (
          <span className="error-cell" title={`${r.health.last_error.message} (تلاش: ${r.health.last_error.attempts}، ${r.health.last_error.duration_ms}ms)`}>
            <code>{r.health.last_error.code}</code>
            <span className="muted small ellipsis">{r.health.last_error.message}</span>
          </span>
        ) : (
          <span className="muted">—</span>
        ),
      sortValue: (r) => r.health.consecutive_failures,
    },
    {
      key: "status",
      label: "وضعیت",
      render: (r) => <StatusDot status={r.health.status} error={r.health.last_error?.code} latency={r.health.latency_ms} mode={mode} />,
      sortValue: (r) => r.health.status,
    },
  ];

  const lastCycle = snapshot.usage;
  const meta = snapshot.meta;

  return (
    <section>
      <div className="system-grid">
        <div className="card sys-card">
          <h3>منابع</h3>
          <ul className="kv">
            <li><span>کل منابع ثبت‌شده</span><b>{formatAmount(sources.length, mode)}</b></li>
            <li><span>فعال (ok)</span><b className="good">{formatAmount(count("ok"), mode)}</b></li>
            <li><span>قدیمی (stale)</span><b className="warn">{formatAmount(count("stale"), mode)}</b></li>
            <li><span>نیمه‌فعال (degraded)</span><b className="warn">{formatAmount(count("degraded"), mode)}</b></li>
            <li><span>خطا (failed)</span><b className="bad">{formatAmount(count("failed"), mode)}</b></li>
            <li><span>غیرفعال</span><b>{formatAmount(count("disabled"), mode)}</b></li>
          </ul>
        </div>
        <div className="card sys-card">
          <h3>Cron و Snapshot</h3>
          <ul className="kv">
            <li><span>بازه استعلام</span><b>{digitsOf(`${meta.update_interval_sec}s`, mode)}</b></li>
            <li><span>آخرین انتشار</span><b>{formatRelative(meta.generated_at, mode, nowMs)}</b></li>
            <li><span>مدت آخرین چرخه</span><b>{digitsOf(`${meta.cycle_duration_ms}ms`, mode)}</b></li>
            <li><span>استعلام بعدی</span><b>{formatCountdown(Date.parse(meta.next_cycle_at) - nowMs, mode)}</b></li>
            <li><span>پنجره تازگی قیمت</span><b>{digitsOf(`${meta.freshness_sec}s`, mode)}</b></li>
            <li><span>زمان سرور</span><b>{formatRelative(meta.server_time, mode, nowMs)}</b></li>
            <li><span>Storage</span><b>{storageFa(meta.storage)}</b></li>
          </ul>
        </div>
        <div className="card sys-card">
          <h3>مصرف امروز (UTC {digitsOf(lastCycle.date, mode)})</h3>
          <ul className="kv">
            <li><span>اجرای Cron</span><b>{formatAmount(lastCycle.cron_runs, mode)}</b></li>
            <li><span>درخواست خارجی</span><b>{formatAmount(lastCycle.external_requests, mode)}</b></li>
            <li><span>موفق</span><b className="good">{formatAmount(lastCycle.successes, mode)}</b></li>
            <li><span>ناموفق</span><b className="bad">{formatAmount(lastCycle.failures, mode)}</b></li>
          </ul>
          <p className="hint muted small">سهمیه پلن رایگان: ۱۰۰,۰۰۰ درخواست Worker و ۵۰ subrequest در هر اجرا — جزئیات در COST-ANALYSIS.md</p>
        </div>
      </div>

      <h3 className="section-title">وضعیت تفصیلی منابع</h3>
      <DataTable rows={rows} columns={cols} rowKey={(r) => r.id} emptyText="منبعی ثبت نشده است" />

      <h3 className="section-title">قیمت‌های حذف‌شده از میانگین (شفافیت کامل)</h3>
      <ExcludedTable snapshot={snapshot} mode={mode} />
    </section>
  );
}

function ExcludedTable({ snapshot, mode }: { snapshot: Snapshot; mode: DigitMode }) {
  const items = [
    ...snapshot.gold18.excluded,
    ...snapshot.gold24.excluded,
    ...snapshot.comparison18.excluded,
    ...snapshot.xaut.excluded,
    ...snapshot.usdt.excluded,
  ];
  const seen = new Set<string>();
  const rows = items.filter((e) => {
    const k = `${e.source_id}|${e.reason}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (rows.length === 0) return <p className="hint muted small">همه قیمت‌ها در محدوده اعتبار هستند — هیچ حذفی انجام نشده است.</p>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>منبع</th>
            <th>مقدار</th>
            <th>دلیل حذف</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={`${e.source_id}|${e.reason}`}>
              <td>{e.source_id}</td>
              <td className="num">{Number(e.value).toLocaleString(mode === "fa" ? "fa-IR" : "en-US")}</td>
              <td className="muted">{e.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function storageFa(s: Snapshot["meta"]["storage"]): string {
  if (s === "durable_object") return "Durable Object (SQLite)";
  if (s === "kv") return "Workers KV (fallback)";
  return "نامشخص";
}

function assetFa(s: Snapshot["sources"][number]): string {
  const map: Record<string, string> = {
    platform_gold: "طلا پلتفرم",
    digital_gold: "طلا دیجیتال",
    gold_ref: "مرجع طلا",
    global_xaut: "انس XAUT",
    global_paxg: "انس PAXG",
    global_ref: "مرجع انس",
    usdt: "تتر",
  };
  const base = map[s.asset_type] ?? s.asset_type;
  return base + (s.purity ? ` ${s.purity === 18 ? "۱۸ع" : "۲۴ع"}` : "");
}
