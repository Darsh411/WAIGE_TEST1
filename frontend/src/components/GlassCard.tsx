import type { ReactNode } from 'react'
import './GlassCard.css'

interface GlassCardProps {
  label: string
  tag?: string
  children: ReactNode
}

export default function GlassCard({ label, tag, children }: GlassCardProps) {
  return (
    <div className="glass-card">
      <div className="glass-card-head">
        <span className="glass-card-label">{label}</span>
        {tag && <span className="glass-card-tag">{tag}</span>}
      </div>
      <div className="glass-card-body">{children}</div>
    </div>
  )
}
