import { useId, useState } from 'react'
import './AttendanceCalendar.css'

type DayStatus = 'PR' | 'AB' | 'LV' | 'HL' | 'WO' | null

// Static sample month until an attendance-calendar endpoint is available.
const JUNE_2026: Record<number, DayStatus> = {
  1: 'AB',
  2: 'PR', 3: 'PR', 4: 'PR', 5: 'PR',
  6: 'WO', 7: 'WO',
  8: 'PR', 9: 'PR', 10: 'PR', 11: 'PR', 12: 'LV',
  13: 'WO', 14: 'WO',
  15: 'HL', 16: 'PR', 17: 'PR', 18: 'PR', 19: 'AB',
  20: 'WO', 21: 'WO',
  27: 'WO', 28: 'WO',
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => {
  const m = String(i + 1).padStart(2, '0')
  const label = new Date(2026, i).toLocaleString('en', { month: 'short' })
  return { value: `2026-${m}`, label: `${label}-2026` }
})

const STATUS_CLASS: Record<string, string> = {
  PR: 'atc-day--present',
  AB: 'atc-day--absent',
  LV: 'atc-day--leave',
  HL: 'atc-day--holiday',
  WO: 'atc-day--weekoff',
}

const LEGEND = [
  { cls: 'absent', text: 'Absent (AB)' },
  { cls: 'weekoff', text: 'Week Off (WO)' },
  { cls: 'present', text: 'Present (PR)' },
  { cls: 'leave', text: 'Leave (LV)' },
  { cls: 'holiday', text: 'Holiday (HL)' },
]

/** Monthly attendance calendar card, Mon-first, with a month picker. */
export default function AttendanceCalendar() {
  const [selectedMonth, setSelectedMonth] = useState('2026-06')
  // Two instances can share a page, so ids must not collide.
  const id = useId()
  const headingId = `${id}-heading`
  const pickerId = `${id}-month`

  const [year, month] = selectedMonth.split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  const firstDow = new Date(year, month - 1, 1).getDay()
  const startOffset = firstDow === 0 ? 6 : firstDow - 1

  const getStatus = (day: number): DayStatus => {
    if (selectedMonth === '2026-06') return JUNE_2026[day] ?? null
    const dow = new Date(year, month - 1, day).getDay()
    return dow === 0 || dow === 6 ? 'WO' : null
  }

  return (
    <section className="g-card atc" aria-labelledby={headingId}>
      <div className="g-card-head">
        <span id={headingId} className="g-card-label">Attendance Calendar</span>
        <label className="atc-sr-only" htmlFor={pickerId}>Select month</label>
        <select
          id={pickerId}
          className="atc-month-select"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
        >
          {MONTH_OPTIONS.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
      </div>

      <div className="g-card-body">
        <div className="atc-cal-grid" role="grid" aria-label="Monthly attendance calendar">
          {DAY_NAMES.map((d) => (
            <div key={d} className="atc-cal-day-name" role="columnheader">{d}</div>
          ))}

          {Array.from({ length: startOffset }, (_, i) => (
            <div key={`blank-${i}`} className="atc-day atc-day--empty" />
          ))}

          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = i + 1
            const status = getStatus(day)
            return (
              <div
                key={day}
                className={`atc-day ${status ? STATUS_CLASS[status] : ''}`}
                role="gridcell"
                aria-label={`${day}${status ? ` - ${status}` : ''}`}
              >
                <span className="atc-day-num">{day}</span>
                {status && <span className="atc-day-code">{status}</span>}
              </div>
            )
          })}
        </div>

        <div className="atc-legend" aria-label="Calendar legend">
          {LEGEND.map((l) => (
            <div key={l.cls} className="atc-legend-item">
              <span className={`atc-legend-dot atc-legend-dot--${l.cls}`} />
              <span>{l.text}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
