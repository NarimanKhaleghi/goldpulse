import { useEffect, useRef, useState } from "react";
import { formatCountdown, type DigitMode } from "../services/format";

interface Props {
  nextCycleAt: string;
  serverTime: string;
  mode: DigitMode;
  onDue: () => void;
  /** true while the very first fetch of this page load is still in flight */
  pending?: boolean;
}

type Phase = "normal" | "syncing" | "waiting" | "delayed";

/**
 * Countdown to the next collection cycle, driven locally in the browser.
 * Clock skew vs the server is compensated from meta.server_time.
 * Never goes negative: it switches to "waiting" then "delayed".
 *
 * `pending` matters on a cold start: the first paint may come from
 * localStorage, so an hour-old snapshot must not be presented as a cron
 * delay before the network answer arrives.
 */
export function Countdown({ nextCycleAt, serverTime, mode, onDue, pending = false }: Props) {
  const skew = useRef(Date.parse(serverTime) - Date.now());
  const target = useRef(Date.parse(nextCycleAt) + skew.current);
  const [remaining, setRemaining] = useState(() => target.current - Date.now());
  const firedRef = useRef(false);

  useEffect(() => {
    skew.current = Date.parse(serverTime) - Date.now();
    target.current = Date.parse(nextCycleAt) + skew.current;
    firedRef.current = false;
    setRemaining(target.current - Date.now());
  }, [nextCycleAt, serverTime]);

  useEffect(() => {
    const t = setInterval(() => {
      const rem = target.current - Date.now();
      setRemaining(rem);
      if (rem <= 0 && !firedRef.current) {
        firedRef.current = true;
        onDue();
      }
    }, 500);
    return () => clearInterval(t);
  }, [onDue]);

  const phase: Phase = remaining > 0 ? "normal" : pending ? "syncing" : remaining > -20_000 ? "waiting" : "delayed";
  const delaySec = Math.floor(-remaining / 1000);

  return (
    <div className="countdown" data-phase={phase} title="زمان تا استعلام بعدی سامانه">
      {phase === "normal" && (
        <>
          <span className="countdown-label">به‌روزرسانی بعدی</span>
          <span className="countdown-value">{formatCountdown(remaining, mode)}</span>
        </>
      )}
      {phase === "syncing" && <span className="countdown-waiting">در حال دریافت داده تازه…</span>}
      {phase === "waiting" && <span className="countdown-waiting">در انتظار داده جدید…</span>}
      {phase === "delayed" && (
        <span className="countdown-delayed">
          تأخیر در استعلام (+{formatCountdown(delaySec * 1000, mode)})
        </span>
      )}
    </div>
  );
}
