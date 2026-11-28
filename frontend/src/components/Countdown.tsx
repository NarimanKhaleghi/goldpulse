import { useEffect, useRef, useState } from "react";
import { formatCountdown, type DigitMode } from "../services/format";

interface Props {
  nextCycleAt: string;
  serverTime: string;
  mode: DigitMode;
  onDue: () => void;
}

type Phase = "normal" | "waiting" | "delayed";

/**
 * Countdown to the next collection cycle, driven locally in the browser.
 * Clock skew vs the server is compensated from meta.server_time.
 * Never goes negative: it switches to "waiting" then "delayed".
 */
export function Countdown({ nextCycleAt, serverTime, mode, onDue }: Props) {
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

  const phase: Phase = remaining > 0 ? "normal" : remaining > -20_000 ? "waiting" : "delayed";
  const delaySec = Math.floor(-remaining / 1000);

  return (
    <div className="countdown" data-phase={phase} title="زمان تا استعلام بعدی سامانه">
      {phase === "normal" && (
        <>
          <span className="countdown-label">به‌روزرسانی بعدی</span>
          <span className="countdown-value">{formatCountdown(remaining, mode)}</span>
        </>
      )}
      {phase === "waiting" && <span className="countdown-waiting">در انتظار داده جدید…</span>}
      {phase === "delayed" && (
        <span className="countdown-delayed">
          تأخیر در استعلام (+{formatCountdown(delaySec * 1000, mode)})
        </span>
      )}
    </div>
  );
}
