import { useCallback, useState } from "react";
import type { DigitMode } from "../services/format";

const KEY = "gp-digits";

export function useDigits(): { mode: DigitMode; toggle: () => void } {
  const [mode, setMode] = useState<DigitMode>(
    (localStorage.getItem(KEY) as DigitMode) || "fa"
  );
  const toggle = useCallback(() => {
    setMode((m) => {
      const next = m === "fa" ? "en" : "fa";
      localStorage.setItem(KEY, next);
      return next;
    });
  }, []);
  return { mode, toggle };
}
