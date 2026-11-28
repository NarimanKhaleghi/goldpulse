import { useMemo, useState, type ReactNode } from "react";

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => number | string;
  className?: string;
}

interface Props<T> {
  rows: T[];
  columns: Array<Column<T>>;
  rowKey: (row: T) => string;
  initialSortKey?: string;
  initialDir?: "asc" | "desc";
  emptyText?: string;
  rowClass?: (row: T) => string;
}

/**
 * Sortable, responsive table. On narrow screens each row becomes a card
 * (CSS-only, via data-label attributes) so users never scroll horizontally.
 */
export function DataTable<T>({ rows, columns, rowKey, initialSortKey, initialDir = "asc", emptyText, rowClass }: Props<T>) {
  const [sortKey, setSortKey] = useState<string | undefined>(initialSortKey);
  const [dir, setDir] = useState<"asc" | "desc">(initialDir);

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const mul = dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * mul;
      return String(va).localeCompare(String(vb), "fa") * mul;
    });
  }, [rows, columns, sortKey, dir]);

  const toggle = (key: string) => {
    const col = columns.find((c) => c.key === key);
    if (!col?.sortValue) return;
    if (sortKey === key) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setDir("asc");
    }
  };

  if (rows.length === 0) {
    return <div className="table-empty">{emptyText ?? "داده‌ای برای نمایش وجود ندارد"}</div>;
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                onClick={() => toggle(c.key)}
                className={`${c.sortValue ? "sortable" : ""} ${sortKey === c.key ? "sorted" : ""} ${c.className ?? ""}`}
                aria-sort={sortKey === c.key ? (dir === "asc" ? "ascending" : "descending") : "none"}
              >
                <span>{c.label}</span>
                {c.sortValue && <span className="sort-arrow">{sortKey === c.key ? (dir === "asc" ? "↑" : "↓") : "↕"}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)} className={rowClass?.(row)}>
              {columns.map((c) => (
                <td key={c.key} className={c.className} data-label={c.label}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
