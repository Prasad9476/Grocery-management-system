export const DataTable = ({ columns, data, loading = false, onRowClick, emptyIcon = '📋', emptyHint }) => {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <svg className="animate-spin h-8 w-8 text-sky-400" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <p className="text-slate-400 text-sm">Loading...</p>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
        <span className="text-4xl opacity-40">{emptyIcon}</span>
        <p className="text-slate-400 text-sm">No data available</p>
        {emptyHint && <p className="text-slate-500 text-xs">{emptyHint}</p>}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-3xl border border-white/10 shadow-soft bg-slate-950/90">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr className="bg-slate-900/80 text-slate-300">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className="px-5 py-4 text-left text-sm font-semibold tracking-wide"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr
              key={row.id || idx}
              onClick={() => onRowClick?.(row)}
              role={onRowClick ? 'button' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(row); } : undefined}
              className={`border-t border-white/10 hover:bg-slate-900/70 ${
                onRowClick ? 'cursor-pointer' : ''
              }`}
            >
              {columns.map((col) => (
                <td key={col.key} className="px-5 py-4 text-sm text-slate-200 align-top">
                  {col.render ? col.render(row[col.key], row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
