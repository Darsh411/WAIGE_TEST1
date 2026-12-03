import type { ReactNode } from 'react'
import './TableToolbar.css'

interface TableToolbarProps {
  /** Slot for status text or row count. */
  meta?: ReactNode
  /** Slot for icon buttons. */
  children?: ReactNode
}

/**
 * Compact toolbar for a ReportTable header — pairs a meta string (e.g.
 * "Rows: 1-10 of 42") with a row of small icon buttons.
 */
export default function TableToolbar({ meta, children }: TableToolbarProps) {
  return (
    <>
      {meta && <span className="table-toolbar-meta">{meta}</span>}
      {children && <div className="table-toolbar-icons">{children}</div>}
    </>
  )
}

interface ToolbarBtnProps {
  icon: ReactNode
  label: string
  onClick?: () => void
}

export function ToolbarBtn({ icon, label, onClick }: ToolbarBtnProps) {
  return (
    <button
      type="button"
      className="table-toolbar-btn"
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {icon}
    </button>
  )
}
