import { useMemo, useState } from 'react'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import DataState from '../components/DataState'
import {
  PageHead,
  ReportTable,
  formatDate,
  type Column,
} from '../components/reports'
import { FormSelect } from '../components/form'
import { pickNumber, pickString } from '../utils/apiFields'
import type { AttendanceReportItem } from '../types/employee'
import './AttendanceReport.css'
import PageLoader from '../components/PageLoader'

// GET /employees/attendance-report
//
// UPDATED contract: the endpoint takes a date range
// (attendance_from_date / attendance_to_date) and returns one row per day, with
// the period totals repeated on every row. It previously took branch/company/
// month and returned a pre-rendered HTML calendar — hence the table below
// rather than an HtmlReport. The employee id comes from the JWT.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const monthOptions = MONTHS.map((label, i) => ({ value: String(i + 1), label }))

// The current year and the four preceding ones.
const yearOptions = Array.from({ length: 5 }, (_, i) => {
  const y = new Date().getFullYear() - i
  return { value: String(y), label: String(y) }
})

const pad = (n: number) => String(n).padStart(2, '0')

/** First and last day of a month as YYYY-MM-DD, built from local parts. */
const monthRange = (year: number, month: number) => ({
  from: `${year}-${pad(month)}-01`,
  to: `${year}-${pad(month)}-${pad(new Date(year, month, 0).getDate())}`,
})

/** '01-June-2026' → '2026-06-01'; ISO and unknown shapes pass through. */
const toIsoDay = (value: string | null): string | null => {
  if (!value) return null
  const raw = value.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const named = raw.match(/^(\d{1,2})[-/\s]([A-Za-z]+)[-/\s](\d{4})$/)
  if (!named) return null
  const month = MONTHS.findIndex(
    (m) => m.toLowerCase().startsWith(named[2].slice(0, 3).toLowerCase())
  )
  return month < 0 ? null : `${named[3]}-${pad(month + 1)}-${pad(Number(named[1]))}`
}

interface AttendanceRow {
  date: string
  dateLabel: string
  code: string
  punchIn: string
  punchOut: string
  hours: string
}

const toRows = (rows: AttendanceReportItem[]): AttendanceRow[] =>
  rows
    .map((row) => {
      const raw = pickString(row, ['attendance_date', 'att_date', 'date'])
      const iso = toIsoDay(raw)
      const hours = pickNumber(row, ['number_of_hours', 'hours', 'total_hours'])
      return {
        date: iso ?? raw ?? '',
        dateLabel: iso ? formatDate(iso) : (raw ?? '—'),
        code: pickString(row, ['attendance_code', 'att_code', 'status']) ?? '—',
        punchIn: pickString(row, ['punch_in_time', 'punchin', 'in_time']) ?? '—',
        punchOut: pickString(row, ['punch_out_time', 'punchout', 'out_time']) ?? '—',
        hours: hours === null ? '—' : hours.toFixed(2),
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))

/** Chip colour by attendance code — mint present, rose absent, amber otherwise. */
const codeClass = (code: string): string => {
  const c = code.toLowerCase()
  if (c.includes('present')) return 'att-chip att-chip--ok'
  if (c.includes('absent')) return 'att-chip att-chip--bad'
  if (c.includes('not punched')) return 'att-chip att-chip--warn'
  return 'att-chip'
}

export default function AttendanceReport() {
  const now = new Date()
  const [month, setMonth] = useState(String(now.getMonth() + 1))
  const [year, setYear] = useState(String(now.getFullYear()))

  const range = monthRange(Number(year), Number(month))

  // Only the date range is needed now — no branch, company or EMPMAID — so the
  // report no longer waits on the employee context.
  const { data, loading, error, reload } = useApiResource<AttendanceReportItem[]>(
    () =>
      employeeService.attendanceReport({
        attendance_from_date: range.from,
        attendance_to_date: range.to,
      }),
    [range.from, range.to]
  )

  const rows = useMemo(() => toRows(data ?? []), [data])

  // The totals repeat on every row, so they are read off the first.
  const summary = useMemo(() => {
    const first = data?.[0]
    if (!first) return null
    return {
      name: pickString(first, ['empname', 'employee_name']),
      status: pickString(first, ['empstatus', 'status']),
      total: pickNumber(first, ['total_days']),
      absent: pickNumber(first, ['absend_days', 'absent_days']),
      holiday: pickNumber(first, ['holiday_days']),
      leave: pickNumber(first, ['leave_days']),
    }
  }, [data])

  const columns = useMemo<Column<AttendanceRow>[]>(
    () => [
      { key: 'dateLabel', label: 'Date', width: '140px' },
      {
        key: 'code',
        label: 'Status',
        width: '150px',
        render: (row) => <span className={codeClass(row.code)}>{row.code}</span>,
      },
      { key: 'punchIn', label: 'Punch In', width: '130px' },
      { key: 'punchOut', label: 'Punch Out', width: '130px' },
      { key: 'hours', label: 'Hours', width: '110px', numeric: true },
    ],
    []
  )

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="report-page wide-page">
      <PageHead title="Attendance Report" sub="Daily attendance for the month" />

      <div className="att-filters">
        <FormSelect label="Month" value={month} onChange={setMonth} options={monthOptions} />
        <FormSelect label="Year" value={year} onChange={setYear} options={yearOptions} />
      </div>

      {summary && (
        <div className="att-summary">
          {summary.name && (
            <span className="att-summary-name">
              {summary.name}
              {summary.status ? ` · ${summary.status}` : ''}
            </span>
          )}
          <span className="att-stat">Total {summary.total ?? '—'}</span>
          <span className="att-stat att-stat--bad">Absent {summary.absent ?? '—'}</span>
          <span className="att-stat">Holiday {summary.holiday ?? '—'}</span>
          <span className="att-stat">Leave {summary.leave ?? '—'}</span>
        </div>
      )}

      <DataState
        loading={false}
        error={error}
        isEmpty={rows.length === 0}
        onRetry={reload}
        emptyText="No attendance data found for this month."
      />

      {!error && rows.length > 0 && (
        <ReportTable<AttendanceRow> columns={columns} rows={rows} />
      )}
    </div>
  )
}
