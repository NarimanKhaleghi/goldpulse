export type TabId = "gold18" | "gold24" | "compare" | "ounce" | "usdt" | "system";

export const TABS: Array<{ id: TabId; label: string; icon: string }> = [
  { id: "gold18", label: "طلای ۱۸ عیار", icon: "18" },
  { id: "gold24", label: "طلای ۲۴ عیار", icon: "24" },
  { id: "compare", label: "مقایسه یکپارچه", icon: "⇄" },
  { id: "ounce", label: "انس جهانی", icon: "$" },
  { id: "usdt", label: "تتر", icon: "₮" },
  { id: "system", label: "وضعیت سیستم", icon: "♥" },
];

interface Props {
  active: TabId;
  onChange: (t: TabId) => void;
}

export function Tabs({ active, onChange }: Props) {
  return (
    <nav className="tabs" role="tablist" aria-label="بخش‌های داشبورد">
      {TABS.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          className={`tab ${active === t.id ? "active" : ""}`}
          onClick={() => onChange(t.id)}
        >
          <span className="tab-icon" aria-hidden="true">{t.icon}</span>
          {t.label}
        </button>
      ))}
    </nav>
  );
}
