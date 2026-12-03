import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import DataState from '../../components/DataState'
import {
  PageHead,
  ReportTable,
  formatAmount,
  formatDate,
  formatMonthLong,
  type Column,
} from '../../components/reports'
import { FormSelect } from '../../components/form'
import { pickNumber, pickString, toIsoPeriod } from '../../utils/apiFields'
import { isEmptyPayslip, splitPayslipRows, toPayPeriodLabel } from '../../utils/payslip'
import type {
  PayrollSummaryItem,
  PayslipBreakdown,
} from '../../types/employee'
import './Report.css'
import PageLoader from '../../components/PageLoader'
import PayslipModal from './PayslipModal'

// Two endpoints back this page:
//
//   GET /v1/employees/payroll-summary  — every pay period of a financial year
//   §6.10 GET /v1/employees/payslip    — earnings and deductions for one period
//
// The summary is the page: a required Financial Year parameter over a table of
// periods. "View Payslip" opens that period in PayslipModal — the app's own
// modal, matching every other popup in the portal.
//
// §6.10 returns STRUCTURED ROWS rather than a pre-rendered HTML document, so
// the breakdown is built from those rows. Only two things are derived: the
// earnings and deductions totals, and net pay as their difference — the
// response carries no GROSS/TOTDED/NETPAY line. Every other figure is shown
// exactly as the API sent it. The header block (company name, address, PF/UAN,
// days info, amount in words) is NOT in the payload, so it is not shown rather
// than invented.

/**
 * View Payslip was turned off while §6.10 returned a pre-rendered HTML document
 * the page could not reliably lay out. The endpoint now returns structured
 * earnings and deductions, so the control is live again. Set to false to grey
 * it out without removing the flow.
 */
const PAYSLIP_ENABLED = true

/**
 * '2026-2027' → that year and the three before it, newest first. Anything the
 * pattern doesn't fit is offered on its own rather than guessed at.
 */
const recentFinancialYears = (current: string | null, count = 4): string[] => {
  if (!current) return []
  const match = current.match(/^(\d{4})\s*-\s*\d{2,4}$/)
  if (!match) return [current]
  const start = Number(match[1])
  return Array.from({ length: count }, (_, i) => `${start - i}-${start - i + 1}`)
}

interface SummaryRow {
  /** 'YYYY-MM', or null when the period can't be parsed (no payslip link). */
  period: string | null
  periodLabel: string
  salaryType: string | null
  gross: number | null
  deductions: number | null
  netPay: number | null
}

const toSummaryRows = (rows: PayrollSummaryItem[]): SummaryRow[] =>
  rows
    .map((row) => {
      const raw = pickString(row, ['payperiod', 'pay_period', 'period', 'month'])
      const period = toIsoPeriod(raw)
      return {
        period,
        periodLabel: period ? formatMonthLong(`${period}-01`) : (raw ?? '—'),
        salaryType: pickString(row, [
          'salarytype', 'salary_type', 'saltype', 'sal_type', 'paytype', 'pay_type',
        ]),
        gross: pickNumber(row, ['gross', 'grosspay', 'gross_salary', 'grossamount']),
        deductions: pickNumber(row, [
          'totded', 'total_deduction', 'totaldeductions', 'deductions',
        ]),
        // `netpay` and `anetpay` are the same figure in the documented sample;
        // prefer the plain one and fall back to the "actual" spelling.
        netPay: pickNumber(row, ['netpay', 'anetpay', 'net_pay', 'net_salary']),
      }
    })
    // Newest period first — the API's own order isn't guaranteed.
    .sort((a, b) => (b.period ?? '').localeCompare(a.period ?? ''))

const money = (n: number | null) => (n === null ? '—' : formatAmount(n))

export default function EmployeePaySlip() {
  const navigate = useNavigate()
  const {
    employeeId,
    employeeMainId,
    companyCode,
    financialYear,
    loading: contextLoading,
  } = useEmployee()

  const [finYear, setFinYear] = useState<string>('')
  // The period whose payslip is being fetched, so its row can show progress.
  const [opening, setOpening] = useState<string | null>(null)
  /* The open payslip. Non-null means the modal is up; `loading` holds it on the
     spinner until this period's own response lands. `period` identifies which
     request the result belongs to. */
  const [payslip, setPayslip] = useState<{
    period: string
    periodLabel: string
    breakdown: PayslipBreakdown | null
    error: string | null
    loading: boolean
  } | null>(null)

  // Defaults to the employee context's financial year until the user picks.
  const selectedFy = finYear || financialYear || ''

  /* ─── Table: every pay period of the selected financial year ─── */

  const summaryReady = Boolean(employeeMainId !== null && selectedFy && companyCode)

  const {
    data: summaryData,
    loading: summaryLoading,
    error: summaryError,
    reload: reloadSummary,
  } = useApiResource<PayrollSummaryItem[]>(
    () =>
      employeeService.payrollSummary({
        num_empmaid: employeeMainId as number,
        financialyear: selectedFy,
        compcode: companyCode as string,
      }),
    [employeeMainId, selectedFy, companyCode],
    summaryReady
  )

  const summaryRows = useMemo(() => toSummaryRows(summaryData ?? []), [summaryData])

  // empid / firstname / doj repeat on every row — read them off the first.
  const employeeMeta = useMemo(() => {
    const first = summaryData?.[0]
    if (!first) return null
    const name = pickString(first, ['firstname', 'empname', 'employee_name', 'name'])
    const id = pickString(first, ['empid', 'employee_id'])
    const doj = pickString(first, ['doj', 'date_of_joining'])
    return [id, name, doj ? `Joined ${formatDate(doj.slice(0, 10))}` : null]
      .filter(Boolean)
      .join('  ·  ')
  }, [summaryData])

  /* ─── Opening a payslip ─── */

  const openPayslip = useCallback(async (row: SummaryRow) => {
    if (!row.period) return

    // Open the modal first and load into it, so the reader sees the period
    // they picked while the request is in flight.
    const period = row.period
    setPayslip({
      period,
      periodLabel: row.periodLabel,
      breakdown: null,
      error: null,
      loading: true,
    })
    setOpening(period)

    /* Only write the result if this is still the payslip on screen. Closing the
       modal, or picking a different period, must not be undone by an earlier
       request landing late. */
    const settle = (
      next: { breakdown: PayslipBreakdown | null; error: string | null }
    ) =>
      setPayslip((current) =>
        current?.period === period
          ? { ...current, ...next, loading: false }
          : current
      )

    try {
      const rows = await employeeService.payslip({
        char_companycode: companyCode as string,
        char_employeeid: employeeId as string,
        // The endpoint takes the long-form label ('July 2025'), not the
        // 'YYYY-MM' the summary rows carry. Built from the ISO period rather
        // than reusing periodLabel, which is localised for display.
        reqmonthyear_payperiod: toPayPeriodLabel(period) ?? row.periodLabel,
      })

      const breakdown = splitPayslipRows(rows)
      const empty = isEmptyPayslip(breakdown)

      settle({
        breakdown: empty ? null : breakdown,
        error: empty ? `No payslip found for ${row.periodLabel}.` : null,
      })
    } catch {
      settle({
        breakdown: null,
        error: `Could not load the payslip for ${row.periodLabel}.`,
      })
    } finally {
      setOpening((current) => (current === period ? null : current))
    }
  }, [companyCode, employeeId])

  const fyOptions = useMemo(
    () => recentFinancialYears(financialYear).map((y) => ({ value: y, label: y })),
    [financialYear]
  )

  // Only carry the column when the API actually sends a salary type.
  const hasSalaryType = summaryRows.some((r) => r.salaryType)

  const columns = useMemo<Column<SummaryRow>[]>(() => {
    const cols: Column<SummaryRow>[] = [
      {
        key: 'payslip',
        label: '',
        width: '150px',
        render: (row) =>
          row.period ? (
            <button
              type="button"
              className="report-link-btn"
              onClick={() => openPayslip(row)}
              disabled={!PAYSLIP_ENABLED || opening !== null}
              title={PAYSLIP_ENABLED ? undefined : 'Payslip view is unavailable'}
              aria-label={`View payslip for ${row.periodLabel}`}
            >
              {/* No "Opening…" state: the modal is up from the click and
                  carries the loading state itself. */}
              View Payslip
            </button>
          ) : null,
      },
      {
        key: 'itcomp',
        label: '',
        width: '180px',
        render: () => (
          <button
            type="button"
            className="report-link-btn"
            onClick={() => navigate('/payroll-reports/it-computation')}
          >
            View IT Computation
          </button>
        ),
      },
      { key: 'periodLabel', label: 'Payperiod', width: '160px' },
      ...(hasSalaryType
        ? [
            {
              key: 'salaryType',
              label: 'Salary Type',
              width: '140px',
              render: (row: SummaryRow) => row.salaryType ?? '—',
            } as Column<SummaryRow>,
          ]
        : []),
      {
        key: 'gross',
        label: 'Gross',
        width: '150px',
        numeric: true,
        render: (row) => money(row.gross),
      },
      {
        key: 'deductions',
        label: 'Total Deduction',
        width: '160px',
        numeric: true,
        render: (row) => money(row.deductions),
      },
      {
        key: 'netPay',
        label: 'Net Pay',
        width: '150px',
        numeric: true,
        render: (row) => <strong>{money(row.netPay)}</strong>,
      },
    ]
    return cols
  }, [opening, hasSalaryType, navigate, openPayslip])

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || summaryLoading) return <PageLoader />

  return (
    <div className="report-page wide-page">
      <PageHead title="Employee Pay Slip" sub="Monthly salary statement" />

      {fyOptions.length > 0 && (
        <div className="report-filters">
          <FormSelect
            label="Financial Year"
            value={selectedFy}
            onChange={setFinYear}
            options={fyOptions}
          />
        </div>
      )}

      {employeeMeta && <p className="report-meta">{employeeMeta}</p>}

      <DataState loading={false} error={summaryError} onRetry={reloadSummary} />

      {!summaryError && (
        <ReportTable<SummaryRow>
          columns={columns}
          rows={summaryRows}
          emptyText="No payroll summary for this financial year."
        />
      )}

      <PayslipModal
        open={payslip !== null}
        onClose={() => setPayslip(null)}
        periodLabel={payslip?.periodLabel ?? ''}
        employeeMeta={employeeMeta ?? ''}
        breakdown={payslip?.breakdown ?? null}
        loading={payslip?.loading ?? false}
        error={payslip?.error ?? null}
      />
    </div>
  )
}
