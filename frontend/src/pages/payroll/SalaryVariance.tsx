import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import DataState from '../../components/DataState'
import {
  PageHead,
  ReportTable,
  ReportPagination,
  formatAmount,
  formatMonthLong,
  type Column,
} from '../../components/reports'
import type { SalaryVarianceItem } from '../../types/employee'
import './Report.css'
import './SalaryVariance.css'
import PageLoader from '../../components/PageLoader'

// §6.13 Salary Variance — GET /v1/employees/salary-variance.
//
// Compares each pay component between the current pay period
// (reqmonthyear_payperiod) and the previous one (reqmonthyear_spayperiod).
// Both periods come from the employee context, so the page takes no input.

/** Legacy DB functions return amounts as strings on this endpoint. */
const num = (value: number | string | null | undefined): number => {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

const columns: Column<SalaryVarianceItem>[] = [
  { key: 'paydesc', label: 'Component' },
  { key: 'type', label: 'Type', width: '120px' },
  {
    key: 'prvemont',
    label: 'Previous',
    width: '140px',
    numeric: true,
    render: (r) => formatAmount(num(r.prvemont)),
  },
  {
    key: 'curmonth',
    label: 'Current',
    width: '140px',
    numeric: true,
    render: (r) => formatAmount(num(r.curmonth)),
  },
  {
    key: 'var',
    label: 'Variance',
    width: '140px',
    numeric: true,
    render: (r) => {
      const v = num(r.var)
      const cls = v > 0 ? 'sv-up' : v < 0 ? 'sv-down' : ''
      return (
        <span className={cls}>
          {v > 0 ? '+' : ''}
          {formatAmount(v)}
        </span>
      )
    },
  },
  { key: 'remarks', label: 'Remarks' },
]

export default function SalaryVariance() {
  const {
    companyCode,
    payPeriod,
    sPayPeriod,
    employeeMainId,
    branchId,
    loading: contextLoading,
    error: contextError,
  } = useEmployee()

  const ready = Boolean(
    companyCode &&
      payPeriod &&
      sPayPeriod &&
      employeeMainId !== null &&
      branchId !== null
  )

  const { data, loading, error, reload } = useApiResource<SalaryVarianceItem[]>(
    () =>
      employeeService.salaryVariance({
        char_companycode: companyCode as string,
        reqmonthyear_spayperiod: sPayPeriod as string,
        reqmonthyear_payperiod: payPeriod as string,
        num_employeemainid: employeeMainId as number,
        num_branchid: branchId as number,
      }),
    [companyCode, payPeriod, sPayPeriod, employeeMainId, branchId],
    ready
  )

  const rows = data ?? []
  const netVariance = rows.reduce((sum, r) => sum + num(r.var), 0)

  const sub =
    payPeriod && sPayPeriod
      ? `${formatMonthLong(`${sPayPeriod}-01`)} vs ${formatMonthLong(`${payPeriod}-01`)}`
      : 'Component-wise comparison across pay periods'

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || loading) return <PageLoader />

  return (
    <div className="report-page wide-page">
      <PageHead title="Salary Variance" sub={sub} />

      {rows.length > 0 && (
        <div className="sv-summary">
          <span className="sv-summary-label">Net variance</span>
          <span
            className={`sv-summary-value ${netVariance > 0 ? 'sv-up' : netVariance < 0 ? 'sv-down' : ''}`}
          >
            {netVariance > 0 ? '+' : ''}
            {formatAmount(netVariance)}
          </span>
        </div>
      )}

      <DataState
        loading={contextLoading || loading}
        error={contextError ?? error}
        isEmpty={ready && !loading && !error && rows.length === 0}
        onRetry={reload}
        loadingText="Comparing pay periods…"
        emptyText="No salary variance found between these pay periods."
      />

      {!contextLoading && !loading && !error && rows.length > 0 && (
        <ReportTable<SalaryVarianceItem>
          columns={columns}
          rows={rows}
          footer={<ReportPagination from={1} to={rows.length} total={rows.length} />}
        />
      )}
    </div>
  )
}
