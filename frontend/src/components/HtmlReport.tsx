import './HtmlReport.css'

// Renders server-generated report HTML (payslip §6.10, attendance calendar
// §6.6, slab details §6.12).
//
// TRUST BOUNDARY: the markup is injected verbatim via dangerouslySetInnerHTML.
// It is trusted because it originates from the PayAzzure API itself over an
// authenticated, tenant-isolated channel (reference §3.5) — not from user
// input. If these endpoints ever echo user-supplied content, sanitize here
// (e.g. DOMPurify) before this component is reused.

interface HtmlReportProps {
  html: string
  /** Accessible label for the report region. */
  label: string
}

export default function HtmlReport({ html, label }: HtmlReportProps) {
  return (
    <div
      className="html-report"
      role="region"
      aria-label={label}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
