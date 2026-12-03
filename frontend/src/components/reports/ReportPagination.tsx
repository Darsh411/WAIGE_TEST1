import './ReportPagination.css'

interface ReportPaginationProps {
  from: number
  to: number
  total: number
  onPrev?: () => void
  onNext?: () => void
  hasPrev?: boolean
  hasNext?: boolean
}

/**
 * Footer pagination strip — read-only count plus optional prev/next buttons.
 * Designed to pass to `<ReportTable footer={...} />`.
 */
export default function ReportPagination({
  from,
  to,
  total,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
}: ReportPaginationProps) {
  return (
    <>
      <span>
        Rows: {from}–{to} of {total}
      </span>
      {(onPrev || onNext) && (
        <div className="rp-btns">
          <button
            type="button"
            className="rp-btn"
            onClick={onPrev}
            disabled={!hasPrev}
            aria-label="Previous page"
          >
            ‹
          </button>
          <button
            type="button"
            className="rp-btn"
            onClick={onNext}
            disabled={!hasNext}
            aria-label="Next page"
          >
            ›
          </button>
        </div>
      )}
    </>
  )
}
