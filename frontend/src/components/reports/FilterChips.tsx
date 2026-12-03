import { useState } from 'react'
import './FilterChips.css'

export interface Chip {
  id: string
  label: string
  /** Whether this chip can be removed via the × icon. Defaults true. */
  removable?: boolean
}

interface FilterChipsProps {
  /** "Params" or any leading title. */
  title?: string
  chips: Chip[]
}

/**
 * Visual filter chips strip. Each chip shows label and an × that removes it
 * from the visible row only (no real filter logic — data is mocked).
 */
export default function FilterChips({ title = 'Params', chips }: FilterChipsProps) {
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const visible = chips.filter((c) => !removed.has(c.id))

  if (visible.length === 0) return null

  return (
    <div className="filter-chips" role="group" aria-label="Active filters">
      <span className="filter-chips-title">{title}</span>
      <button
        type="button"
        className="filter-chip filter-chip--clear"
        onClick={() => setRemoved(new Set(chips.map((c) => c.id)))}
        aria-label="Clear all filters"
      >
        ×
      </button>
      {visible.map((c) => (
        <span key={c.id} className="filter-chip">
          {c.label}
          {(c.removable ?? true) && (
            <button
              type="button"
              className="filter-chip-close"
              onClick={() => setRemoved((p) => new Set(p).add(c.id))}
              aria-label={`Remove ${c.label}`}
            >
              ×
            </button>
          )}
        </span>
      ))}
    </div>
  )
}
