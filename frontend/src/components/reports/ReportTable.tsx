import type { ReactNode } from 'react'
import './ReportTable.css'

export type ColAlign = 'left' | 'right' | 'center'

export interface Column<T> {
  key: string
  label: string
  /** Column width — any valid grid-template-columns value (e.g. '120px', '1.5fr'). */
  width?: string
  align?: ColAlign
  /** Right-align by default and format with tabular-nums. */
  numeric?: boolean
  /** Custom cell renderer; defaults to row[key]. */
  render?: (row: T, index: number) => ReactNode
}

export interface RowMeta {
  /** Emphasize a row (Total / Grand Total / GROSS / NET). */
  emphasis?: 'total' | 'grand-total' | 'accent'
}

interface ReportTableProps<T> {
  /** Section label rendered above the table. */
  title?: string
  /** Right side of the toolbar header (icons, count, etc). */
  toolbar?: ReactNode
  columns: Column<T>[]
  rows: T[]
  /** Map a row to optional meta — only needed if you have Total / subtotal rows. */
  rowMeta?: (row: T, index: number) => RowMeta | undefined
  /** Rendered below the table — e.g. <ReportPagination /> */
  footer?: ReactNode
  /** Shown when rows is empty. */
  emptyText?: string
}

export default function ReportTable<T>({
  title,
  toolbar,
  columns,
  rows,
  rowMeta,
  footer,
  emptyText = 'No records found.',
}: ReportTableProps<T>) {
  const cellAlign = (c: Column<T>): ColAlign =>
    c.align ?? (c.numeric ? 'right' : 'left')

  return (
    <section className="report-table">
      {(title || toolbar) && (
        <header className="report-table-head">
          {title && <h3 className="report-table-title">{title}</h3>}
          {toolbar && <div className="report-table-toolbar">{toolbar}</div>}
        </header>
      )}

      <div className="report-table-scroll">
        <table className="report-table-grid">
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={`rt-th rt-align-${cellAlign(c)}`}
                  style={c.width ? { width: c.width } : undefined}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="rt-empty" colSpan={columns.length}>
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row, i) => {
                const meta = rowMeta?.(row, i)
                const cls =
                  meta?.emphasis === 'grand-total'
                    ? 'rt-tr rt-grand-total'
                    : meta?.emphasis === 'total'
                      ? 'rt-tr rt-total'
                      : meta?.emphasis === 'accent'
                        ? 'rt-tr rt-accent'
                        : 'rt-tr'
                return (
                  <tr key={i} className={cls}>
                    {columns.map((c) => {
                      const content = c.render
                        ? c.render(row, i)
                        : ((row as Record<string, unknown>)[c.key] as ReactNode)
                      return (
                        <td
                          key={c.key}
                          className={`rt-td rt-align-${cellAlign(c)}${c.numeric ? ' rt-num' : ''}`}
                        >
                          {content ?? '—'}
                        </td>
                      )
                    })}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {footer && <footer className="report-table-foot">{footer}</footer>}
    </section>
  )
}
