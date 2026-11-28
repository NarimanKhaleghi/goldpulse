import { APP_NAME, APP_NAME_FA } from "../types";
import type { DigitMode } from "../services/format";
import type { Theme } from "../hooks/useTheme";

interface Props {
  theme: Theme;
  onToggleTheme: () => void;
  digits: DigitMode;
  onToggleDigits: () => void;
  canInstall: boolean;
  onInstallClick: () => void;
}

export function Header({ theme, onToggleTheme, digits, onToggleDigits, canInstall, onInstallClick }: Props) {
  return (
    <header className="header">
      <div className="brand">
        <div className="brand-logo" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12h4l2-7 4 14 2-7h6" />
          </svg>
        </div>
        <div>
          <h1 className="brand-title">{APP_NAME}</h1>
          <div className="brand-sub">{APP_NAME_FA} · مانیتورینگ لحظه‌ای بازار آنلاین طلا</div>
        </div>
      </div>
      <div className="header-actions">
        {canInstall && (
          <button className="btn btn-ghost btn-install" onClick={onInstallClick} title="نصب برنامه">
            ⤓ نصب
          </button>
        )}
        <button className="btn btn-ghost" onClick={onToggleDigits} title="تغییر نمایش ارقام">
          {digits === "fa" ? "123" : "۱۲۳"}
        </button>
        <button className="btn btn-ghost" onClick={onToggleTheme} title="تغییر تم">
          {theme === "dark" ? "☀" : "☾"}
        </button>
      </div>
    </header>
  );
}
