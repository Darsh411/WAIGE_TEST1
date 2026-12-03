import { useMemo } from 'react'
import {
  PageHead,
  ReportTable,
  formatAmount,
  formatDate,
  type Column,
} from '../../components/reports'
import DataState from '../../components/DataState'
import { useApiResource } from '../../hooks/useApiResource'
import { useEmployee } from '../../context/employee-context'
import { payrollService } from '../../services/payroll.service'
import { parseCtcBreakup } from '../../utils/ctcBreakup'
import type { CurrentCtcItem } from '../../types/payroll'

interface HeaderRow {
  sno: number
  effectiveDate: string | null
  currentAnnualCTC: number | null
  monthlyFixedCompensation: number | null
}

interface ElementRow {
  sno: number | null
  payElementType: string
  payElementDescription: string
  latestAnnualAmount: number | null
  latestMonthlyAmount: number | null
  isTotal?: boolean
}

/* Missing values render as a dash, never 0 — on a salary report a fabricated
 * zero reads as a real figure. */
const amount = (n: number | null) => (n === null ? '—' : formatAmount(n))
const date = (d: string | null) => (d ? formatDate(d.slice(0, 10)) : '—')

const headerCols: Column<HeaderRow>[] = [
  { key: 'sno', label: 'S.no', width: '70px', align: 'center' },
  { key: 'effectiveDate', label: 'Effective Date', width: '1fr', render: (r) => date(r.effectiveDate) },
  { key: 'currentAnnualCTC', label: 'Current Annual CTC', width: '1fr', numeric: true, render: (r) => amount(r.currentAnnualCTC) },
  { key: 'monthlyFixedCompensation', label: 'Monthly Fixed Compensation', width: '1fr', numeric: true, render: (r) => amount(r.monthlyFixedCompensation) },
]

const elementCols: Column<ElementRow>[] = [
  {
    key: 'sno',
    label: 'S.no',
    width: '70px',
    align: 'center',
    render: (r) => (r.isTotal ? <strong>Total:</strong> : r.sno),
  },
  { key: 'payElementType', label: 'Pay Element Type', width: '1fr' },
  {
    key: 'payElementDescription',
    label: 'Pay Element Description',
    width: '1.5fr',
    render: (r) => (r.isTotal ? '' : r.payElementDescription),
  },
  { key: 'latestAnnualAmount', label: 'Latest Annual Amount', width: '160px', numeric: true, render: (r) => amount(r.latestAnnualAmount) },
  { key: 'latestMonthlyAmount', label: 'Latest Monthly Amount', width: '160px', numeric: true, render: (r) => amount(r.latestMonthlyAmount) },
]

export default function CurrentCTC() {
  const { companyId, branchId, financialYear, payPeriod, employeeMainId } =
    useEmployee()

  /* Unlike every other endpoint this one wants the NUMERIC company id, which
   * Global Variables is not documented as returning. The request is gated on
   * having all five real values rather than sending a guess. */
  const ready =
    companyId !== null &&
    branchId !== null &&
    employeeMainId !== null &&
    Boolean(financialYear) &&
    Boolean(payPeriod)

  const { data, loading, error, reload } = useApiResource<CurrentCtcItem[]>(
    () =>
      payrollService.currentCtc({
        num_companyid: companyId as number,
        num_branchid: branchId as number,
        financial_year: financialYear as string,
        reqmonthyear_payperiod: payPeriod as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyId, branchId, financialYear, payPeriod, employeeMainId],
    ready
  )

  // The payload is a single record wrapping a JSON column — see ctcBreakup.ts.
  const breakup = useMemo(() => parseCtcBreakup(data ?? []), [data])

  const header = useMemo<HeaderRow[]>(
    () =>
      breakup?.summary
        ? [
            {
              sno: 1,
              effectiveDate: breakup.summary.effectiveDate,
              currentAnnualCTC: breakup.summary.annualCtc,
              monthlyFixedCompensation: breakup.summary.monthlyAmount,
            },
          ]
        : [],
    [breakup]
  )

  const rows = useMemo<ElementRow[]>(() => {
    const elements = breakup?.elements ?? []
    if (elements.length === 0) return []

    const mapped: ElementRow[] = elements.map((e, i) => ({
      sno: i + 1,
      payElementType: e.natureOfPay,
      payElementDescription: e.description,
      latestAnnualAmount: e.totalPayable,
      latestMonthlyAmount: e.monthAmount,
    }))

    /* A total is only appended when every element carried an annual amount.
     * Summing a partial list would print a number that is quietly wrong. */
    if (!mapped.every((r) => r.latestAnnualAmount !== null)) return mapped

    return [
      ...mapped,
      {
        sno: null,
        payElementType: '',
        payElementDescription: '',
        latestAnnualAmount: mapped.reduce((s, r) => s + (r.latestAnnualAmount ?? 0), 0),
        latestMonthlyAmount: mapped.reduce((s, r) => s + (r.latestMonthlyAmount ?? 0), 0),
        isTotal: true,
      },
    ]
  }, [breakup])

  const nothing = rows.length === 0 && header.length === 0

  return (
    <div className="report-page wide-page">
      <PageHead title="Current CTC" />

      {!ready && !loading ? (
        <DataState
          loading={false}
          error="Waiting on the employee session — company id, branch, financial year and pay period are all required by this report."
        />
      ) : null}

      {ready && (loading || error || nothing) ? (
        <DataState
          loading={loading}
          error={error}
          isEmpty={nothing}
          onRetry={reload}
          loadingText="Loading current CTC…"
          emptyText="No CTC records for this pay period."
        />
      ) : null}

      {header.length > 0 && (
        <ReportTable<HeaderRow> columns={headerCols} rows={header} />
      )}
      {rows.length > 0 && (
        <ReportTable<ElementRow>
          title="Pay Element Amount"
          columns={elementCols}
          rows={rows}
          rowMeta={(r) => (r.isTotal ? { emphasis: 'total' } : undefined)}
        />
      )}
    </div>
  )
}
