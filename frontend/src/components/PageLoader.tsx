import './PageLoader.css'

// The one loading state every API-backed screen shows before its data arrives.
//
// Pages render this INSTEAD of their content — not alongside it. Drawing a
// header, an empty table and a spinner all at once is what made loading look
// different from screen to screen; a single icon is the same everywhere.

interface PageLoaderProps {
  /** Announced to screen readers. Not shown — the icon carries the UI. */
  label?: string
}

export default function PageLoader({ label = 'Loading' }: PageLoaderProps) {
  return (
    <div className="page-loader" role="status" aria-live="polite" aria-busy="true">
      <span className="page-loader-spinner" aria-hidden="true" />
      <span className="page-loader-label">{label}</span>
    </div>
  )
}
