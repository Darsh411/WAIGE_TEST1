import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './FormField.css'
import './Popover.css'

interface PopoverDateFieldProps {
  /** Optional — omit when the parent already renders its own label. */
  label?: string
  /** ISO date string YYYY-MM-DD */
  value?: string
  placeholder?: string
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  /** Validation message; shown below the field and forces the invalid style. */
  error?: string
  /** Emits ISO date YYYY-MM-DD */
  onChange?: (value: string) => void
  /** Just the calendar button, no text field — for toolbars that jump a view
   *  to the picked date. */
  iconOnly?: boolean
  /** ISO date the calendar opens on when there is no value, without marking
   *  it selected — e.g. the month a page is currently showing. */
  openAt?: string
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const pad = (n: number) => String(n).padStart(2, '0')

const toDisplay = (iso?: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  if (!y || !m || !d) return ''
  return `${d}/${m}/${y}`
}

const fromDisplay = (s: string): string | null => {
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return null
  const [, d, mo, y] = m
  const di = Number(d),
    mi = Number(mo),
    yi = Number(y)
  if (mi < 1 || mi > 12 || di < 1 || di > 31) return null
  const dt = new Date(yi, mi - 1, di)
  if (
    dt.getFullYear() !== yi ||
    dt.getMonth() !== mi - 1 ||
    dt.getDate() !== di
  )
    return null
  return `${yi}-${pad(mi)}-${pad(di)}`
}

const toISO = (y: number, m: number, d: number) =>
  `${y}-${pad(m + 1)}-${pad(d)}`

const buildGrid = (year: number, month: number) => {
  const first = new Date(year, month, 1)
  const startWeekday = first.getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const daysInPrev = new Date(year, month, 0).getDate()
  const cells: Array<{ y: number; m: number; d: number; outside: boolean }> = []
  for (let i = startWeekday - 1; i >= 0; i--) {
    const prevMonth = month === 0 ? 11 : month - 1
    const prevYear = month === 0 ? year - 1 : year
    cells.push({
      y: prevYear,
      m: prevMonth,
      d: daysInPrev - i,
      outside: true,
    })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ y: year, m: month, d, outside: false })
  }
  // Only render the weeks the month actually spans (5 rows for most months,
  // 6 only when a month overflows) instead of always padding to 6.
  const total = Math.ceil(cells.length / 7) * 7
  let nextDay = 1
  while (cells.length < total) {
    const nm = month === 11 ? 0 : month + 1
    const ny = month === 11 ? year + 1 : year
    cells.push({ y: ny, m: nm, d: nextDay++, outside: true })
  }
  return cells
}

interface CalDropdownProps {
  label: string
  value: number
  options: { value: number; label: string }[]
  onPick: (value: number) => void
}

/** Month / year picker for the calendar header. A custom list rather than a
 *  native <select>: the browser sizes a select's popup itself, and this list
 *  shows six options at a time and scrolls the rest, with the current one
 *  scrolled into view on opening. */
function CalDropdown({ label, value, options, onPick }: CalDropdownProps) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const current = options.find((o) => o.value === value)

  // Open with the current option third from the top, on whole rows, so the
  // six visible options are never cut in half.
  useLayoutEffect(() => {
    const list = listRef.current
    const selected = list?.querySelector<HTMLElement>('.is-selected')
    if (!open || !list || !selected) return
    const index = options.findIndex((o) => o.value === value)
    list.scrollTop = Math.max(0, index - 2) * selected.offsetHeight
    // Opening is the only trigger; the list is rebuilt closed on every pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  return (
    <div className="popover-cal-dd" ref={wrapRef}>
      <button
        type="button"
        className="popover-cal-select"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        {current?.label}
      </button>
      {open && (
        <ul className="popover-cal-dd-list" role="listbox" aria-label={label} ref={listRef}>
          {options.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                className={'popover-cal-dd-opt' + (o.value === value ? ' is-selected' : '')}
                onClick={() => {
                  onPick(o.value)
                  setOpen(false)
                }}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function PopoverDateField({
  label,
  value,
  placeholder = 'DD/MM/YYYY',
  disabled,
  required,
  invalid,
  error,
  onChange,
  iconOnly,
  openAt,
}: PopoverDateFieldProps) {
  const showInvalid = invalid || !!error
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(toDisplay(value))
  const today = new Date()
  const seed = value
    ? value.split('-').map(Number)
    : [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  const [viewYear, setViewYear] = useState(seed[0])
  const [viewMonth, setViewMonth] = useState(seed[1] - 1)
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const wrapRef = useRef<HTMLDivElement>(null)
  const controlRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setText(toDisplay(value))
    if (value) {
      const [y, m] = value.split('-').map(Number)
      setViewYear(y)
      setViewMonth(m - 1)
    }
  }, [value])

  // Position the portalled panel next to the control, flipping above / clamping
  // horizontally so it stays within the viewport (it escapes any clipping parent).
  const updatePosition = useCallback(() => {
    const control = controlRef.current
    if (!control) return
    const rect = control.getBoundingClientRect()
    const panelH = panelRef.current?.offsetHeight ?? 330
    const panelW = panelRef.current?.offsetWidth ?? 280
    const gap = 8
    let top = rect.bottom + gap
    if (rect.bottom + gap + panelH > window.innerHeight && rect.top - gap - panelH > 0) {
      top = rect.top - gap - panelH
    }
    let left = rect.left
    if (left + panelW > window.innerWidth - 8) left = window.innerWidth - panelW - 8
    if (left < 8) left = 8
    setPos({ top, left })
  }, [])

  useLayoutEffect(() => {
    if (open) updatePosition()
  }, [open, viewYear, viewMonth, updatePosition])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node
      if (wrapRef.current?.contains(t) || panelRef.current?.contains(t)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open, updatePosition])

  const commitText = () => {
    if (!text) {
      onChange?.('')
      return
    }
    const iso = fromDisplay(text)
    if (iso) {
      onChange?.(iso)
    } else {
      setText(toDisplay(value))
    }
  }

  const selectDay = (y: number, m: number, d: number) => {
    const iso = toISO(y, m, d)
    onChange?.(iso)
    setText(toDisplay(iso))
    setOpen(false)
  }

  const prev = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }
  const next = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const jumpTo = (y: number, m: number) => {
    setViewYear(y)
    setViewMonth(m)
  }
  // Brings the view back to the current month; picking a day stays explicit.
  const goToday = () => jumpTo(today.getFullYear(), today.getMonth())

  // Year dropdown: 80 years back (dates of birth) to 10 ahead, widened to
  // include the viewed year if ‹ › have stepped past either end.
  const firstYear = Math.min(today.getFullYear() - 80, viewYear)
  const lastYear = Math.max(today.getFullYear() + 10, viewYear)
  const yearOptions = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i)

  const grid = buildGrid(viewYear, viewMonth)
  const selectedISO = value
  const todayISO = toISO(today.getFullYear(), today.getMonth(), today.getDate())

  return (
    <div className={iconOnly ? 'popover-icon-only' : 'form-field'} ref={wrapRef}>
      {label !== undefined && !iconOnly && (
        <label className="form-label">
          {label}
          {required && <span className="form-required" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="popover-control" ref={controlRef}>
        {!iconOnly && (
          <input
            className={`form-control popover-input${showInvalid ? ' is-invalid' : ''}`}
            type="text"
            value={text}
            placeholder={placeholder}
            disabled={disabled}
            inputMode="numeric"
            aria-invalid={showInvalid}
            onChange={(e) => setText(e.target.value)}
            onBlur={commitText}
            onFocus={() => setOpen(true)}
          />
        )}
        <button
          type="button"
          className="popover-trigger"
          onClick={() => {
            if (!open && !value && openAt) {
              const [y, m] = openAt.split('-').map(Number)
              jumpTo(y, m - 1)
            }
            setOpen((v) => !v)
          }}
          disabled={disabled}
          aria-label="Open calendar"
          // Alone in a toolbar it is the control, so it must take focus.
          tabIndex={iconOnly ? 0 : -1}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </button>

        {open &&
          createPortal(
            <div
              className="popover-panel popover-cal"
              role="dialog"
              ref={panelRef}
              style={{ position: 'fixed', top: pos.top, left: pos.left }}
            >
            <div className="popover-cal-head">
              <button
                type="button"
                className="popover-nav"
                onClick={prev}
                aria-label="Previous month"
              >
                ‹
              </button>
              {/* Month and year are dropdowns, so any month or year is one
                  pick away instead of a run of ‹ › clicks. */}
              <div className="popover-cal-title">
                <CalDropdown
                  label="Month"
                  value={viewMonth}
                  options={MONTHS.map((name, m) => ({ value: m, label: name }))}
                  onPick={(m) => jumpTo(viewYear, m)}
                />
                <CalDropdown
                  label="Year"
                  value={viewYear}
                  options={yearOptions.map((y) => ({ value: y, label: String(y) }))}
                  onPick={(y) => jumpTo(y, viewMonth)}
                />
              </div>
              <button
                type="button"
                className="popover-nav"
                onClick={next}
                aria-label="Next month"
              >
                ›
              </button>
            </div>
            <div className="popover-cal-weekdays">
              {WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <div className="popover-cal-grid">
              {grid.map((c, i) => {
                const iso = toISO(c.y, c.m, c.d)
                const isSelected = selectedISO === iso
                const isToday = todayISO === iso
                return (
                  <button
                    key={i}
                    type="button"
                    className={
                      'popover-cal-day' +
                      (c.outside ? ' is-outside' : '') +
                      (isSelected ? ' is-selected' : '') +
                      (isToday && !isSelected ? ' is-today' : '')
                    }
                    onClick={() => selectDay(c.y, c.m, c.d)}
                  >
                    {c.d}
                  </button>
                )
              })}
            </div>
            <div className="popover-cal-foot">
              <button type="button" className="popover-cal-today" onClick={goToday}>
                Today
              </button>
            </div>
          </div>,
            document.body
          )}
      </div>
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
