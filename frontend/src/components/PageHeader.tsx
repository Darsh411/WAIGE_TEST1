import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  crumb?: string
  badge?: ReactNode
}

export default function PageHeader({ title, subtitle, crumb, badge }: PageHeaderProps) {
  return (
    <div className="view-head">
      {crumb && (
        <div className="view-crumb" dangerouslySetInnerHTML={{ __html: crumb }} />
      )}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '16px', flexWrap: 'wrap' }}>
        <h1 className="view-title">{title}</h1>
        {badge}
      </div>
      {subtitle && <p className="view-sub">{subtitle}</p>}
    </div>
  )
}
