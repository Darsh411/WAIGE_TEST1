import PageHeader from '../../components/PageHeader'
import StatusChip from '../../components/StatusChip'
import DataState from '../../components/DataState'
import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import type { LeaveReportItem } from '../../types/employee'
import '../LeaveDetails.css'
import PageLoader from '../../components/PageLoader'

// §6.5 Subordinate Leave Report — leave applications submitted by employees
// reporting to the authenticated user. Same row shape as the employee's own
// leave report (§6.4), except the status arrives as `status` rather than
// `pgstatus`.

const fmtDate = (iso: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return d && m && y ? `${d}/${m}/${y}` : iso
}

const SESSION_LABELS: Record<string, string> = {
  FN: 'First Half',
  AN: 'Second Half',
  FD: 'Full Day',
}
const fmtSession = (s: string) => SESSION_LABELS[s] ?? s

const isApproved = (status: string) => /approved/i.test(status)

export default function TeamLeave() {
  const { employeeId } = useEmployee()

  const { data, loading, error, reload } = useApiResource<LeaveReportItem[]>(
    () => employeeService.subordinateLeaveReport(employeeId as string),
    [employeeId],
    Boolean(employeeId)
  )

  const rows = data ?? []

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Team Leave Requests" />

      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Subordinate Leave Applications</span>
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
          emptyText="No leave applications from your team."
        />

        {!loading && !error && rows.length > 0 && (
          <div className="d-table-wrap">
            <table className="d-table">
              <thead>
                <tr>
                  <th className="d-th">Application No.</th>
                  <th className="d-th">Employee</th>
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
                  const status = row.status ?? row.pgstatus ?? ''
                  return (
                    <tr key={row.docid} className="d-row">
                      <td className="d-td d-muted">{row.docid}</td>
                      <td className="d-td d-bold">{row.empname_display}</td>
                      <td className="d-td">{fmtDate(row.docdate)}</td>
                      <td className="d-td">{row.leavedesc}</td>
                      <td className="d-td">{fmtDate(row.leave_from)}</td>
                      <td className="d-td">{fmtSession(row.from_session)}</td>
                      <td className="d-td">{fmtDate(row.leave_to)}</td>
                      <td className="d-td">{fmtSession(row.to_session)}</td>
                      <td className="d-td d-num">{row.noofdays.toFixed(2)}</td>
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
