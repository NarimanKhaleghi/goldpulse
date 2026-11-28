import { isIos } from "../hooks/useInstallPrompt";

interface Props {
  open: boolean;
  canInstall: boolean;
  onAccept: () => Promise<void>;
  onDismiss: () => void;
  onClose: () => void;
}

/**
 * Install dialog: Chromium uses the native prompt, iOS Safari shows a
 * step-by-step visual guide (Share -> Add to Home Screen).
 */
export function InstallDialog({ open, canInstall, onAccept, onDismiss, onClose }: Props) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="نصب GoldPulse" onClick={(e) => e.stopPropagation()}>
        <div className="modal-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M3 12h4l2-7 4 14 2-7h6" />
          </svg>
        </div>
        <h2 className="modal-title">برای دسترسی سریع‌تر به قیمت لحظه‌ای طلا، GoldPulse را به صفحه اصلی دستگاه خود اضافه کنید.</h2>

        {canInstall ? (
          <div className="modal-actions">
            <button className="btn btn-primary" onClick={() => void onAccept()}>
              نصب برنامه
            </button>
            <button className="btn btn-ghost" onClick={onClose}>
              راهنمای نصب
            </button>
            <button className="btn btn-ghost" onClick={onDismiss}>
              فعلاً نه
            </button>
          </div>
        ) : (
          <IosGuide onDismiss={onDismiss} />
        )}
      </div>
    </div>
  );
}

function IosGuide({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div>
      <ol className="ios-steps">
        <li>
          <strong>۱.</strong> در Safari روی آیکون <ShareIcon /> (اشتراک‌گذاری) در نوار پایین ضربه بزنید.
        </li>
        <li>
          <strong>۲.</strong> گزینه <strong>«Add to Home Screen»</strong> (افزودن به صفحه اصلی) را انتخاب کنید.
        </li>
        <li>
          <strong>۳.</strong> روی <strong>«Add»</strong> (افزودن) ضربه بزنید.
        </li>
      </ol>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onDismiss}>
          متوجه شدم
        </button>
      </div>
    </div>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ verticalAlign: "middle" }}>
      <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
      <path d="M16 6l-4-4-4 4" />
      <path d="M12 2v13" />
    </svg>
  );
}
