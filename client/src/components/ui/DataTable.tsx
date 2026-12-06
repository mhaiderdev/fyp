import type { ReactNode } from 'react';

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
};

type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  emptyMessage?: string;
  getRowId: (row: T) => string;
};

export function DataTable<T>({
  columns,
  rows,
  emptyMessage = 'No records to display.',
  getRowId,
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-white px-4 py-12 text-center text-sm text-[var(--color-muted)] shadow-sm">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-white shadow-sm">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-[#f8f4ee] text-[var(--color-muted)]">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className="px-4 py-3 font-semibold">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getRowId(row)} className="border-t border-[var(--color-border)]">
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-3 text-[var(--color-ink)]">
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
