import { formatRelative, type DigitMode } from "../services/format";
import type { Snapshot } from "../types";

interface Props {
  online: boolean;
  state: "loading" | "live" | "cached" | "error" | "no-api";
  error?: string;
  snapshot: Snapshot | null;
  mode: DigitMode;
  nowMs: number;
}

/** Offline / stale / error banners with an honest data-age statement. */
export function Banner({ online, state, error, snapshot, mode, nowMs }: Props) {
  if (!online) {
    return (
      <div className="banner banner-warn" role="status">
        اتصال اینترنت قطع است · آخرین اطلاعات موجود نمایش داده می‌شود
        {snapshot && <> (مربوط به {formatRelative(snapshot.meta.generated_at, mode, nowMs)})</>}
      </div>
    );
  }
  if (state === "no-api") {
    return (
      <div className="banner banner-error" role="alert">
        اتصال به API برقرار نشد{error ? ` (${error})` : ""} · آدرس Worker را در فایل app-config.json تنظیم کنید یا منتظر اولین اجرای Cron بمانید.
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="banner banner-warn" role="status">
        خطا در دریافت به‌روزرسانی{error ? ` (${error})` : ""} · نمایش آخرین اطلاعات موفق
        {snapshot && <> مربوط به {formatRelative(snapshot.meta.generated_at, mode, nowMs)}</>}
      </div>
    );
  }
  if (state === "cached" && snapshot) {
    const ageSec = (nowMs - Date.parse(snapshot.meta.generated_at)) / 1000;
    if (ageSec > 180) {
      return (
        <div className="banner banner-warn" role="status">
          اطلاعات مربوط به زمان {formatRelative(snapshot.meta.generated_at, mode, nowMs)} است — ممکن است کهنه باشد.
        </div>
      );
    }
  }
  return null;
}
