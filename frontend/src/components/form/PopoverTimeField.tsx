import { useEffect, useRef, useState } from 'react'
import './FormField.css'
import './Popover.css'

interface PopoverTimeFieldProps {
  label: string
  /** 24-hour value HH:MM */
  value?: string
  placeholder?: string
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  /** Emits 24-hour HH:MM */
  onChange?: (value: string) => void
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Convert 24h "HH:MM" to {h12, minute, mer} */
const split24 = (
  iso?: string
): { h12: number; minute: number; mer: 'AM' | 'PM' } | null => {
  if (!iso) return null
  const m = iso.match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return null
  let h = Number(m[1])
  const mi = Number(m[2])
  if (h < 0 || h > 23 || mi < 0 || mi > 59) return null
  const mer: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM'
  if (h === 0) h = 12
  else if (h > 12) h -= 12
  return { h12: h, minute: mi, mer }
}

const toISO = (h12: number, minute: number, mer: 'AM' | 'PM') => {
  let h = h12 % 12
  if (mer === 'PM') h += 12
  return `${pad(h)}:${pad(minute)}`
}

const toDisplay = (iso?: string) => {
  const s = split24(iso)
  if (!s) return ''
  return `${pad(s.h12)}:${pad(s.minute)} ${s.mer}`
}

const fromDisplay = (s: string): string | null => {
  const m = s.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)$/)
  if (!m) return null
  let h12 = Number(m[1])
  const mi = Number(m[2])
  const mer = m[3].toUpperCase() as 'AM' | 'PM'
  if (h12 < 1 || h12 > 12 || mi < 0 || mi > 59) return null
  return toISO(h12, mi, mer)
}

export default function PopoverTimeField({
  label,
  value,
  placeholder = 'HH:MM AM/PM',
  disabled,
  required,
  invalid,
  onChange,
}: PopoverTimeFieldProps) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(toDisplay(value))
  const split = split24(value) ?? { h12: 12, minute: 0, mer: 'PM' as const }
  const [h12, setH12] = useState(split.h12)
  const [minute, setMinute] = useState(split.minute)
  const [mer, setMer] = useState<'AM' | 'PM'>(split.mer)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setText(toDisplay(value))
    const s = split24(value)
    if (s) {
      setH12(s.h12)
      setMinute(s.minute)
      setMer(s.mer)
    }
  }, [value])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        commitFromState()
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, h12, minute, mer])

  const commitFromState = () => {
    const iso = toISO(h12, minute, mer)
    onChange?.(iso)
    setText(toDisplay(iso))
  }

  const commitText = () => {
    if (!text) {
      onChange?.('')
      return
    }
    const iso = fromDisplay(text)
    if (iso) {
      onChange?.(iso)
      const s = split24(iso)!
      setH12(s.h12)
      setMinute(s.minute)
      setMer(s.mer)
    } else {
      setText(toDisplay(value))
    }
  }

  const stepHour = (delta: number) => {
    let next = h12 + delta
    if (next > 12) next = 1
    if (next < 1) next = 12
    setH12(next)
  }
  const stepMinute = (delta: number) => {
    const next =
      delta > 0
        ? Math.floor(minute / 5) * 5 + 5
        : Math.ceil(minute / 5) * 5 - 5
    setMinute(((next % 60) + 60) % 60)
  }
  const toggleMer = () => setMer((m) => (m === 'AM' ? 'PM' : 'AM'))

  return (
    <div className="form-field" ref={wrapRef}>
      <label className="form-label">
        {label}
        {required && <span className="form-required" aria-hidden="true">*</span>}
      </label>
      <div className="popover-control">
        <input
          className={`form-control popover-input${invalid ? ' is-invalid' : ''}`}
          type="text"
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onBlur={commitText}
          onFocus={() => setOpen(true)}
        />
        <button
          type="button"
          className="popover-trigger"
          onClick={() => setOpen((v) => !v)}
          disabled={disabled}
          aria-label="Open time picker"
          tabIndex={-1}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15 14" />
          </svg>
        </button>

        {open && (
          <div className="popover-panel popover-time" role="dialog">
            <div className="popover-time-col">
              <button type="button" className="popover-step" onClick={() => stepHour(1)} aria-label="Hour up">▲</button>
              <div className="popover-time-val popover-time-val-active">{pad(h12)}</div>
              <button type="button" className="popover-step" onClick={() => stepHour(-1)} aria-label="Hour down">▼</button>
            </div>
            <div className="popover-time-sep">:</div>
            <div className="popover-time-col">
              <button type="button" className="popover-step" onClick={() => stepMinute(1)} aria-label="Minute up">▲</button>
              <div className="popover-time-val">{pad(minute)}</div>
              <button type="button" className="popover-step" onClick={() => stepMinute(-1)} aria-label="Minute down">▼</button>
            </div>
            <div className="popover-time-col popover-time-mer">
              <button type="button" className="popover-step" onClick={toggleMer} aria-label="Toggle AM/PM">▲</button>
              <div className="popover-time-val">{mer}</div>
              <button type="button" className="popover-step" onClick={toggleMer} aria-label="Toggle AM/PM">▼</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
