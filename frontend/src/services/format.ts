/** Number/time formatting with Persian/English digit support. */

export type DigitMode = "fa" | "en";

const faLocale = "fa-IR";
const enLocale = "en-US";

function locale(mode: DigitMode): string {
  return mode === "fa" ? faLocale : enLocale;
}

/** Grouped integer/decimal formatting (Rial amounts have no fractions). */
export function formatAmount(value: string | number, mode: DigitMode, decimals = 0): string {
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat(locale(mode), {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
    useGrouping: true,
  }).format(n);
}

/** Price in Rial per gram with 0 decimals (Rial fractions don't exist). */
export function formatRial(value: string | undefined, mode: DigitMode): string {
  if (value === undefined || value === "0" || value === "") return "—";
  return formatAmount(value, mode, 0);
}

export function formatUsd(value: string | undefined, mode: DigitMode, decimals = 2): string {
  if (value === undefined || value === "0" || value === "") return "—";
  return formatAmount(value, mode, decimals);
}

export function formatPercent(value: string | undefined, mode: DigitMode, decimals = 2): string {
  if (value === undefined) return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return sign + formatAmount(Math.abs(n), mode, decimals) + "٪";
}

export function formatTime(iso: string | undefined, mode: DigitMode): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale(mode), {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

/** "همین حالا" / "۴۵ ثانیه پیش" / "۱۲ دقیقه پیش" */
export function formatRelative(iso: string | undefined, mode: DigitMode, nowMs = Date.now()): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const sec = Math.max(0, Math.round((nowMs - t) / 1000));
  if (sec < 5) return "همین حالا";
  if (sec < 60) return `${formatAmount(sec, mode)} ثانیه پیش`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${formatAmount(min, mode)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${formatAmount(h, mode)} ساعت پیش`;
  return `${formatAmount(Math.floor(h / 24), mode)} روز پیش`;
}

export function formatCountdown(ms: number, mode: DigitMode): string {
  const clamped = Math.max(0, ms);
  const total = Math.floor(clamped / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  const latin = `${two(h)}:${two(m)}:${two(s)}`;
  if (mode === "fa") return latin.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  return latin;
}

export function digitsOf(s: string, mode: DigitMode): string {
  if (mode === "fa") return s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  return s;
}
