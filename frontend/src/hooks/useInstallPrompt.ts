/**
 * PWA install UX:
 * - Chromium: capture beforeinstallprompt and show our own dialog.
 * - iOS Safari: capability-based detection (no standalone + no BIP) -> guide.
 * Dismissal is remembered for 14 days. UA sniffing alone is never used as
 * proof of installability.
 */
import { useCallback, useEffect, useState } from "react";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "gp-install-dismissed-at";
const DISMISS_DAYS = 14;

function dismissedRecently(): boolean {
  const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
  if (!at) return false;
  return Date.now() - at < DISMISS_DAYS * 86400_000;
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.platform || "") || (/Mac/.test(navigator.platform || "") && "ontouchend" in document);
}

export type InstallStatus = "hidden" | "prompt" | "ios-guide" | "installed";

export function useInstallPrompt(): {
  status: InstallStatus;
  dialogOpen: boolean;
  canInstall: boolean;
  openDialog: () => void;
  accept: () => Promise<void>;
  dismiss: () => void;
  close: () => void;
} {
  const [bip, setBip] = useState<BIPEvent | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [installed, setInstalled] = useState(isStandalone());

  useEffect(() => {
    const onBip = (e: Event) => {
      e.preventDefault();
      setBip(e as BIPEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setBip(null);
      localStorage.removeItem(DISMISS_KEY);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const canInstall = Boolean(bip) && !installed;
  const iosCandidate = !installed && isIos() && !bip;

  // auto-open once per visit when installable and not recently dismissed
  useEffect(() => {
    if ((canInstall || iosCandidate) && !dismissedRecently()) {
      const t = setTimeout(() => setDialogOpen(true), 2500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [canInstall, iosCandidate]);

  const openDialog = useCallback(() => setDialogOpen(true), []);
  const accept = useCallback(async () => {
    if (bip) {
      await bip.prompt();
      const choice = await bip.userChoice;
      if (choice.outcome === "dismissed") localStorage.setItem(DISMISS_KEY, String(Date.now()));
      setBip(null);
    }
    setDialogOpen(false);
  }, [bip]);
  const dismiss = useCallback(() => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setDialogOpen(false);
  }, []);
  const close = useCallback(() => setDialogOpen(false), []);

  const status: InstallStatus = installed ? "installed" : canInstall ? "prompt" : iosCandidate ? "ios-guide" : "hidden";
  return { status, dialogOpen, canInstall, openDialog, accept, dismiss, close };
}
