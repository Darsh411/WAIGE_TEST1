import type { ReactNode } from 'react'
import AppIcon from '../AppIcon'
import './PageHead.css'

interface PageHeadProps {
  title: string
  sub?: string
  actions?: ReactNode
  /** When provided, renders a back arrow before the title. */
  onBack?: () => void
}

export default function PageHead({ title, sub, actions, onBack }: PageHeadProps) {
  return (
    <header className="page-head">
      <div className="page-head-main">
        {onBack && (
          <button
            type="button"
            className="page-back"
            onClick={onBack}
            aria-label="Go back"
          >
            <AppIcon name="arrow-left" size={18} />
          </button>
        )}
        <div>
          <h1 className="page-title">{title}</h1>
          {sub && <p className="page-sub">{sub}</p>}
        </div>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}
