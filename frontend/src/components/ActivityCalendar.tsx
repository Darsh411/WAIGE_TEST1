import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApiResource } from '../hooks/useApiResource'
import { calendarService } from '../services/calendar.service'
import AppIcon from './AppIcon'
import DataState from './DataState'
import { PopoverDateField } from './form'
import type { CalendarEvent } from '../types/calendar'
import './ActivityCalendar.css'

// The action a cell menu item resolves to. Every action routes to its own
// module page. Feedback: these are first-class screens, not popups — the
// earlier RouteOverlay treatment made them feel like throwaway dialogs and
// stranded the user behind a modal when the page navigated internally.
interface CellAction {
  key: string
  label: string
  icon: 'repeat' | 'calendar-plus' | 'fingerprint' | 'clock' | 'file-edit'
  /** Absolute route the action navigates to. */
  path: string
}
const ACTION_ATT_REG: CellAction = {
  key: 'attendance-regularization',
  label: 'Attendance Regularization',
  icon: 'clock',
  path: '/time-attendance/regularization',
}
const ACTION_LEAVE_REQUEST: CellAction = {
  key: 'leave-request',
  label: 'Leave Request',
  icon: 'calendar-plus',
  path: '/leave-request',
}
const ACTION_PUNCH: CellAction = {
  key: 'punch',
  label: 'Punch In/Out',
  icon: 'fingerprint',
  // Attendance (Standard Hours) is the screen that carries the punch
  // in/out flow, not the Online Attendance module.
  path: '/time-attendance/standard-hours',
}
const ACTION_SHIFT_CHANGE: CellAction = {
  key: 'shift-change',
  label: 'Shift Change',
  icon: 'repeat',
  // Dedicated Shift Change Request page under my-request, not the generic
  // Regularization screen.
  path: '/my-request/shift-change-request',
}

/** Given a cell's ISO date + today's ISO, return the right action set. */
const actionsFor = (iso: string, todayIso: string): CellAction[] => {
  if (iso < todayIso) return [ACTION_ATT_REG, ACTION_LEAVE_REQUEST]
  if (iso === todayIso) return [ACTION_ATT_REG, ACTION_PUNCH, ACTION_LEAVE_REQUEST]
  return [ACTION_SHIFT_CHANGE, ACTION_LEAVE_REQUEST]
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const pad = (n: number) => String(n).padStart(2, '0')
const toISO = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

// Titles arrive as "FIRSTSHIFT:06:00-15:00" — drop the time (everything from the
// colon before the digits) so the cell shows just the shift name.
const shiftName = (title: string): string => title.replace(/:\s*\d.*$/, '').trim() || title

const buildGrid = (year: number, month: number) => {
  const startWeekday = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const daysInPrev = new Date(year, month, 0).getDate()
  const cells: Array<{ y: number; m: number; d: number; outside: boolean }> = []
  for (let i = startWeekday - 1; i >= 0; i--) {
    const pm = month === 0 ? 11 : month - 1
    const py = month === 0 ? year - 1 : year
    cells.push({ y: py, m: pm, d: daysInPrev - i, outside: true })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ y: year, m: month, d, outside: false })
  }
  // Only render the weeks the month actually spans (5 rows for most months).
  const total = Math.ceil(cells.length / 7) * 7
  let nextDay = 1
  while (cells.length < total) {
    const nm = month === 11 ? 0 : month + 1
    const ny = month === 11 ? year + 1 : year
    cells.push({ y: ny, m: nm, d: nextDay++, outside: true })
  }
  return cells
}

export default function ActivityCalendar() {
  const today = new Date()
  const todayISO = toISO(today.getFullYear(), today.getMonth(), today.getDate())
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  // Which cell has its 3-dot action menu open. Null means "none".
  const [menuOpen, setMenuOpen] = useState<string | null>(null)
  /* The date arrived at by clicking an adjacent-month day. Without this the
     click switched the month but nothing marked the day itself, so the date
     you asked for was lost among thirty others. Cleared by the month
     arrows and Today, which are navigation rather than a pick. */
  const [selectedISO, setSelectedISO] = useState<string | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)

  const navigate = useNavigate()
  const openAction = (action: CellAction) => {
    setMenuOpen(null)
    navigate(action.path)
  }

  // Any click outside the currently open menu closes it. Ignores clicks on
  // other menu triggers so they can toggle themselves.
  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('.cal-cell-menu') || t.closest('.cal-cell-more')) return
      setMenuOpen(null)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [menuOpen])

  /* Browsing months drops the picked date — the highlight marks a date the
     user asked for, so it should not follow them around the calendar. */
  const prev = () => {
    setSelectedISO(null)
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else setViewMonth((m) => m - 1)
  }
  const next = () => {
    setSelectedISO(null)
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else setViewMonth((m) => m + 1)
  }
  const goToday = () => {
    setSelectedISO(null)
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
  }

  /* Clicking an adjacent-month day lands on that exact date: switch the view
     to its month and mark the day, rather than only changing the month.
     The mark is an arrival cue, not a selection — it shows which date you
     landed on and then clears itself. Left persistent it just sat there
     afterwards with nothing to dismiss it. */
  const goToDate = (y: number, m: number, iso: string) => {
    setViewYear(y)
    setViewMonth(m)
    setSelectedISO(iso)
  }

  useEffect(() => {
    if (!selectedISO) return
    const t = setTimeout(() => setSelectedISO(null), 1600)
    return () => clearTimeout(t)
  }, [selectedISO])

  const grid = buildGrid(viewYear, viewMonth)

  // Calendar Events — GET /v1/calendar/events.
  // The grid renders leading/trailing days from the neighbouring months, so the
  // fetched range spans the whole grid rather than just the current month.
  const rangeFrom = toISO(grid[0].y, grid[0].m, grid[0].d)
  const last = grid[grid.length - 1]
  const rangeTo = toISO(last.y, last.m, last.d)

  const { data, loading, error, reload } = useApiResource<CalendarEvent[]>(
    () => calendarService.events({ from_date: rangeFrom, to_date: rangeTo }),
    [rangeFrom, rangeTo]
  )

  // Group events by ISO date so each cell is an O(1) lookup.
  const eventsByDate = (data ?? []).reduce<Record<string, CalendarEvent[]>>(
    (acc, event) => {
      ;(acc[event.date] ??= []).push(event)
      return acc
    },
    {}
  )

  // Distinct event types with the colour the API assigned them, for the legend.
  const legend = Array.from(
    (data ?? [])
      .reduce<Map<string, string>>((m, e) => {
        if (e.type && !m.has(e.type)) m.set(e.type, e.color)
        return m
      }, new Map())
      .entries()
  ).map(([type, color]) => ({ type, color }))

  return (
    <section className="cal-card">
      <div className="cal-toolbar">
        <h2 className="cal-title">
          {MONTHS[viewMonth]} {viewYear}
        </h2>
        <div className="cal-controls">
          <button type="button" className="cal-btn" onClick={goToday}>
            Today
          </button>
          <button type="button" className="cal-nav" onClick={prev} aria-label="Previous month">
            ‹
          </button>
          <button type="button" className="cal-nav" onClick={next} aria-label="Next month">
            ›
          </button>
          {/* Same picker as the date fields in the forms (Leave Request etc.):
              pick any date — the month/year strip gets there in a click — and
              the calendar jumps to it. */}
          <PopoverDateField
            iconOnly
            openAt={toISO(viewYear, viewMonth, 1)}
            onChange={(iso) => {
              const [y, m] = iso.split('-').map(Number)
              goToDate(y, m - 1, iso)
            }}
          />
        </div>
      </div>

      <div className="cal-weekdays">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <DataState
        loading={loading}
        error={error}
        onRetry={reload}
        loadingText="Loading events…"
      />

      <div className="cal-grid" ref={gridRef}>
        {grid.map((c, i) => {
          const iso = toISO(c.y, c.m, c.d)
          const isToday = iso === todayISO
          const events = eventsByDate[iso] ?? []
          const isMenuOpen = menuOpen === iso
          return (
            <div
              key={i}
              className={
                'cal-cell' +
                (c.outside ? ' is-outside' : '') +
                (isToday ? ' is-today' : '') +
                (iso === selectedISO ? ' is-selected' : '') +
                (events.length > 0 ? ' has-events' : '') +
                (isMenuOpen ? ' is-menu-open' : '')
              }
              title={events.map((e) => e.title).join('\n') || undefined}
              /* Auto-dismiss the menu when the cursor leaves this cell (the
                 menu is absolutely-positioned inside .cal-cell so it counts
                 as part of the cell's hover area — moving to a neighbour
                 leaves this cell and closes the popup cleanly). Only close
                 if THIS cell owned the open menu, so opening one cell's
                 menu doesn't get killed by a neighbour's mouseleave firing
                 after a fast cursor swipe. */
              onMouseLeave={() => {
                setMenuOpen((prev) => (prev === iso ? null : prev))
              }}
              /* On an adjacent-month day the whole cell lands on that date,
                 not just the numeral — the number alone was a ~10px target in
                 a cell many times its size. The 3-dot button and the menu
                 items stop propagation, so acting on a date does not also
                 navigate the calendar out from under the click. */
              onClick={c.outside ? () => goToDate(c.y, c.m, iso) : undefined}
            >
              {c.outside ? (
                <button
                  type="button"
                  className="cal-daynum cal-daynum--outside"
                  onClick={(e) => {
                    // The cell handler above already does this; kept so the
                    // date stays reachable by keyboard.
                    e.stopPropagation()
                    goToDate(c.y, c.m, iso)
                  }}
                  aria-label={`Go to ${MONTHS[c.m]} ${c.y}`}
                >
                  {c.d}
                </button>
              ) : (
                <span className="cal-daynum">{c.d}</span>
              )}
              {/* 3-dot menu trigger, on every cell including the leading and
                  trailing days of adjacent months. Those days are real dates a
                  user can raise a regularization or leave request against, so
                  withholding the menu made them look disabled for no reason. */}
              <button
                type="button"
                className="cal-cell-more"
                aria-label={`Actions for ${MONTHS[c.m]} ${c.d}`}
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                onClick={(e) => {
                  e.stopPropagation()
                  setMenuOpen((prev) => (prev === iso ? null : iso))
                }}
              >
                {/* Vertical 3-dots glyph. Always visible so users know a
                    per-cell action set exists without hovering first. */}
                ⋮
              </button>
              {isMenuOpen && (
                <div className="cal-cell-menu" role="menu">
                  <div className="cal-cell-menu-head">
                    {MONTHS[c.m].toUpperCase()} {c.d}
                  </div>
                  {actionsFor(iso, todayISO).map((action) => (
                    <button
                      key={action.key}
                      type="button"
                      role="menuitem"
                      className="cal-cell-menu-item"
                      /* Stops the cell's own click handler firing too: on an
                         adjacent-month cell that would shift the calendar to
                         another month at the same moment we navigate away. */
                      onClick={(e) => {
                        e.stopPropagation()
                        openAction(action)
                      }}
                    >
                      <span className="cal-cell-menu-icon"><AppIcon name={action.icon} size={14} /></span>
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
              {events.length > 0 && (
                <span className="cal-events">
                  {events.map((e, ei) => (
                    <span
                      key={ei}
                      className="cal-event-pill"
                      style={{ '--pill': e.color || 'var(--muted)' } as React.CSSProperties}
                      title={e.title}
                    >
                      <span className="cal-event-label">{shiftName(e.title)}</span>
                    </span>
                  ))}
                </span>
              )}
            </div>
          )
        })}
      </div>

      {legend.length > 0 && (
        <div className="cal-status-legend">
          {legend.map(({ type, color }) => (
            <span className="cal-status" key={type}>
              <span
                className="cal-status-dot"
                style={{ background: color || 'var(--muted)' }}
              />
              {type}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
