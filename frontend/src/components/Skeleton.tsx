/** Skeleton loading placeholders (minimal motion). */
export function SkeletonCards() {
  return (
    <div className="top-cards">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card stat-card skeleton">
          <div className="sk-line w-40" />
          <div className="sk-line sk-big w-70" />
          <div className="sk-line w-55" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {["پلتفرم", "قیمت هر گرم", "تغییر", "آخرین دریافت", "وضعیت"].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <tr key={i}>
              {[0, 1, 2, 3, 4].map((c) => (
                <td key={c}>
                  <div className="sk-line" style={{ width: `${45 + ((i * 13 + c * 7) % 40)}%` }} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
