import { useEffect, useMemo, useState } from "react";
import { Header } from "./components/Header";
import { Tabs, type TabId } from "./components/Tabs";
import { Countdown } from "./components/Countdown";
import { TopCards, LastUpdated } from "./components/TopCards";
import { Banner } from "./components/Banner";
import { SkeletonCards, SkeletonTable } from "./components/Skeleton";
import { Footer } from "./components/Footer";
import { InstallDialog } from "./components/InstallDialog";
import { useTheme } from "./hooks/useTheme";
import { useDigits } from "./hooks/useDigits";
import { useSnapshot } from "./hooks/useSnapshot";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import { loadAppConfig, snapshotUrl } from "./services/config";
import { Gold18Page, Gold24Page } from "./pages/GoldPages";
import { ComparisonPage } from "./pages/ComparisonPage";
import { OuncePage } from "./pages/OuncePage";
import { TetherPage } from "./pages/TetherPage";
import { SystemPage } from "./pages/SystemPage";

const VALID_TABS: TabId[] = ["gold18", "gold24", "compare", "ounce", "usdt", "system"];

function tabFromHash(): TabId {
  const h = window.location.hash.replace(/^#\/?/, "") as TabId;
  return VALID_TABS.includes(h) ? h : "gold18";
}

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const { mode, toggle: toggleDigits } = useDigits();
  const install = useInstallPrompt();
  const [cfgReady, setCfgReady] = useState(false);
  const [apiBase, setApiBase] = useState("");
  const [tab, setTab] = useState<TabId>(tabFromHash);
  const [online, setOnline] = useState(navigator.onLine);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    void loadAppConfig().then((c) => {
      setApiBase(c.apiBaseUrl);
      setCfgReady(true);
    });
  }, []);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    const onOff = () => setOnline(navigator.onLine);
    window.addEventListener("online", onOff);
    window.addEventListener("offline", onOff);
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onOff);
      window.removeEventListener("offline", onOff);
      clearInterval(t);
    };
  }, []);

  const feed = useSnapshot(apiBase, cfgReady);
  const snapshot = feed.snapshot;
  const changeTab = (t: TabId) => {
    window.location.hash = `/${t}`;
    setTab(t);
  };

  const content = useMemo(() => {
    if (!cfgReady) return <SkeletonCards />;
    if (!snapshot) {
      return (
        <>
          <SkeletonCards />
          <SkeletonTable />
        </>
      );
    }
    switch (tab) {
      case "gold18":
        return <Gold18Page snapshot={snapshot} mode={mode} />;
      case "gold24":
        return <Gold24Page snapshot={snapshot} mode={mode} />;
      case "compare":
        return <ComparisonPage snapshot={snapshot} mode={mode} />;
      case "ounce":
        return <OuncePage snapshot={snapshot} mode={mode} />;
      case "usdt":
        return <TetherPage snapshot={snapshot} mode={mode} />;
      case "system":
        return <SystemPage snapshot={snapshot} mode={mode} nowMs={nowMs} />;
      default:
        return null;
    }
  }, [cfgReady, snapshot, tab, mode, nowMs]);

  return (
    <div className="app">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        digits={mode}
        onToggleDigits={toggleDigits}
        canInstall={install.canInstall}
        onInstallClick={install.openDialog}
      />

      <main className="main">
        {snapshot && (
          <>
            <div className="headbar">
              <Countdown
                nextCycleAt={snapshot.meta.next_cycle_at}
                serverTime={snapshot.meta.server_time}
                mode={mode}
                onDue={() => feed.refresh()}
                pending={feed.state === "loading"}
              />
              <LastUpdated snapshot={snapshot} mode={mode} nowMs={nowMs} />
            </div>
            <Banner online={online} state={feed.state} error={feed.error} snapshot={snapshot} mode={mode} nowMs={nowMs} />
            <TopCards snapshot={snapshot} mode={mode} nowMs={nowMs} />
          </>
        )}
        {!snapshot && (
          <Banner online={online} state={feed.state} error={feed.error} snapshot={null} mode={mode} nowMs={nowMs} />
        )}

        <Tabs active={tab} onChange={changeTab} />
        {content}
      </main>

      <Footer />
      <InstallDialog
        open={install.dialogOpen}
        canInstall={install.canInstall}
        onAccept={install.accept}
        onDismiss={install.dismiss}
        onClose={install.close}
      />
    </div>
  );
}
