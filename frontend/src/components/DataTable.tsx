import type { ReactNode } from 'react'

interface Column {
  key: string
  label: string
  align?: 'left' | 'right' | 'center'
  className?: string
}

interface DataTableProps {
  columns: Column[]
  data: Record<string, ReactNode>[]
  footer?: Record<string, ReactNode>
  footerClassName?: string
  count?: string
}

export default function DataTable({
  columns,
  data,
  footer,
  footerClassName,
  count,
}: DataTableProps) {
  return (
    <div className="g-card">
      {count && (
        <div className="g-card-head">
          <span className="g-card-label">Records</span>
          <span className="row-count">{count}</span>
        </div>
      )}
      <div className="d-table-wrap">
        <table className="d-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`d-th${col.align === 'right' ? ' d-th-right' : col.align === 'center' ? ' d-th-center' : ''}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, i) => (
              <tr key={i} className="d-row">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`d-td${col.className ? ` ${col.className}` : ''}`}
                  >
                    {row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer && (
            <tfoot>
              <tr className={footerClassName}>
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`d-td${col.className ? ` ${col.className}` : ''}`}
                  >
                    {footer[col.key] ?? ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}
