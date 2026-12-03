import PageHeader from '../components/PageHeader'
import StatusChip from '../components/StatusChip'
import DataState from '../components/DataState'
import { useEmployee } from '../context/employee-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import type { LeaveReportItem } from '../types/employee'
import './LeaveDetails.css'
import PageLoader from '../components/PageLoader'

// Format an ISO date (yyyy-mm-dd) as dd/mm/yyyy for display.
const fmtDate = (iso: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return d && m && y ? `${d}/${m}/${y}` : iso
}

// Legacy session codes -> readable labels.
const SESSION_LABELS: Record<string, string> = {
  FN: 'First Half',
  AN: 'Second Half',
  FD: 'Full Day',
}
const fmtSession = (s: string) => SESSION_LABELS[s] ?? s

const isApproved = (status: string) => /approved/i.test(status)

export default function LeaveDetails() {
  const { employeeId } = useEmployee()

  const { data, loading, error, reload } = useApiResource<LeaveReportItem[]>(
    () => employeeService.leaveReport(employeeId as string),
    [employeeId],
    Boolean(employeeId)
  )

  const rows = data ?? []

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Leave Details" />

      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Leave Details</span>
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
          emptyText="No leave applications found."
        />

        {!loading && !error && rows.length > 0 && (
          <div className="d-table-wrap">
            <table className="d-table">
              <thead>
                <tr>
                  <th className="d-th">Application No.</th>
                  <th className="d-th">Application Date</th>
                  <th className="d-th">Leave Type</th>
                  <th className="d-th">From Date</th>
                  <th className="d-th">From Session</th>
                  <th className="d-th">To Date</th>
                  <th className="d-th">To Session</th>
                  <th className="d-th d-th-right">No. of Days</th>
                  <th className="d-th">Approval Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const status = row.pgstatus ?? row.status ?? ''
                  return (
                    <tr key={row.docid} className="d-row">
                      <td className="d-td d-muted">{row.docid}</td>
                      <td className="d-td">{fmtDate(row.docdate)}</td>
                      <td className="d-td d-bold">{row.leavedesc}</td>
                      <td className="d-td">{fmtDate(row.leave_from)}</td>
                      <td className="d-td">{fmtSession(row.from_session)}</td>
                      <td className="d-td">{fmtDate(row.leave_to)}</td>
                      <td className="d-td">{fmtSession(row.to_session)}</td>
                      {/* TODO: swap toFixed(2) for the per-country/client
                          precision once the backend ships the config API
                          (see feedback: 'API will be provided to make this
                          configurable'). For now, show whole days when the
                          value is an integer and up to 2 decimals otherwise
                          so half-day leaves still read correctly. */}
                      <td className="d-td d-num">
                        {Number.isInteger(row.noofdays)
                          ? row.noofdays
                          : row.noofdays.toFixed(2)}
                      </td>
                      <td className="d-td">
                        <StatusChip
                          label={status}
                          variant={isApproved(status) ? 'ok' : 'warn'}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
