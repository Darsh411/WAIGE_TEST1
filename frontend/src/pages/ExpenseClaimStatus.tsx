import PageHeader from '../components/PageHeader'
import StatusChip from '../components/StatusChip'
import DataState from '../components/DataState'
import { useEmployee } from '../context/employee-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import type { ExpenseClaimItem, ApiNumber } from '../types/employee'
import PageLoader from '../components/PageLoader'

function fmt(n: ApiNumber) {
  return Number(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

// Format an ISO date (yyyy-mm-dd) as dd/mm/yyyy for display.
const fmtDate = (iso: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return d && m && y ? `${d}/${m}/${y}` : iso
}

function statusVariant(status: string): 'ok' | 'warn' | 'err' {
  if (/approved/i.test(status)) return 'ok'
  if (/reject/i.test(status)) return 'err'
  return 'warn'
}

export default function ExpenseClaimStatus() {
  const { employeeId } = useEmployee()

  const { data, loading, error, reload } = useApiResource<ExpenseClaimItem[]>(
    () => employeeService.expenseClaimReport(employeeId as string),
    [employeeId],
    Boolean(employeeId)
  )

  const rows = data ?? []

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Expense Claim Status" />

      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Claim Status</span>
          {rows.length > 0 && (
            <span className="row-count">
              Rows: 1-{rows.length} of {rows.length}
            </span>
          )}
        </div>

        <DataState
          loading={loading}
          error={error}
          isEmpty={rows.length === 0}
          onRetry={reload}
          emptyText="No expense claims found."
        />

        {!loading && !error && rows.length > 0 && (
          <div className="d-table-wrap">
            <table className="d-table">
              <thead>
                <tr>
                  <th className="d-th">Request ID</th>
                  <th className="d-th">Employee ID</th>
                  <th className="d-th">Employee Name</th>
                  <th className="d-th">Expense Category Name</th>
                  <th className="d-th">Expense Sub Category Name</th>
                  <th className="d-th">Expense Date</th>
                  <th className="d-th">Bill Number</th>
                  <th className="d-th d-th-right">Bill Amount</th>
                  <th className="d-th d-th-right">Approved Amount</th>
                  <th className="d-th">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.reqcode} className="d-row">
                    <td className="d-td d-muted">{r.reqcode}</td>
                    <td className="d-td">{r.empid}</td>
                    <td className="d-td d-bold">{r.empname}</td>
                    <td className="d-td">{r.expcat}</td>
                    <td className="d-td">{r.expsubcat}</td>
                    <td className="d-td">{fmtDate(r.expdate)}</td>
                    <td className="d-td">{r.billno}</td>
                    <td className="d-td d-num">{fmt(r.billamt)}</td>
                    <td className="d-td d-num">{fmt(r.appramt)}</td>
                    <td className="d-td">
                      <StatusChip label={r.status} variant={statusVariant(r.status)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
