import './DataState.css'

// Lightweight loading / error / empty renderer for API-backed pages.
// Render it while `loading` or `error` is set, or when there is no data.

interface DataStateProps {
  loading: boolean
  error: string | null
  isEmpty?: boolean
  onRetry?: () => void
  loadingText?: string
  emptyText?: string
  /** Tighter padding, for use inside a card rather than as a whole page state. */
  compact?: boolean
}

export default function DataState({
  loading,
  error,
  isEmpty = false,
  onRetry,
  loadingText = 'Loading…',
  emptyText = 'No records found.',
  compact = false,
}: DataStateProps) {
  const cls = `data-state${compact ? ' data-state--compact' : ''}`

  if (loading) {
    // The loading variant is revealed on a delay (see the CSS) so a fast
    // response never flashes a spinner. Error and empty states show at once.
    return (
      <div className={`${cls} data-state--loading`} role="status" aria-live="polite">
        <span className="data-state-spinner" aria-hidden="true" />
        <span className="data-state-text">{loadingText}</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className={`${cls} data-state--error`} role="alert">
        <span className="data-state-text">{error}</span>
        {onRetry && (
          <button type="button" className="data-state-retry" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    )
  }

  if (isEmpty) {
    return (
      <div className={cls}>
        <span className="data-state-text">{emptyText}</span>
      </div>
    )
  }

  return null
}
