import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import DataState from '../../components/DataState'
import {
  PageHead,
  ReportTable,
  ReportPagination,
  formatDate,
  type Column,
} from '../../components/reports'
import type { ReportingToEmployee, TeamMemberItem } from '../../types/employee'
import './MyTeam.css'
import PageLoader from '../../components/PageLoader'

// §6.1 Reporting To — the employees who report to the authenticated user.
// Plus GET /v1/employees/team-members, which returns the login usernames for
// the same group (including the authenticated employee). The two endpoints are
// keyed differently — reporting-to by employee id, team-members by username —
// so the usernames are shown as their own strip rather than joined into the
// table.

const columns: Column<ReportingToEmployee>[] = [
  { key: 'empid', label: 'Employee ID', width: '160px' },
  { key: 'empname', label: 'Name' },
  {
    key: 'doj',
    label: 'Date of Joining',
    width: '160px',
    render: (r) => formatDate(r.doj),
  },
  { key: 'contactno', label: 'Contact', width: '160px' },
]

export default function MyTeam() {
  const { employeeId } = useEmployee()

  const { data, loading, error, reload } = useApiResource<ReportingToEmployee[]>(
    () => employeeService.reportingTo(employeeId as string),
    [employeeId],
    Boolean(employeeId)
  )

  // Team Members — GET /v1/employees/team-members (no query parameters).
  const { data: memberData } = useApiResource<TeamMemberItem[]>(
    () => employeeService.teamMembers(),
    []
  )

  const team = data ?? []
  const usernames = memberData ?? []

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="report-page wide-page">
      <PageHead title="My Team" sub="Employees reporting to you" />

      {usernames.length > 0 && (
        <div className="mt-usernames">
          <span className="mt-usernames-label">Team usernames</span>
          <div className="mt-username-chips">
            {usernames.map((m) => (
              <span className="mt-username-chip" key={m.username}>
                {m.username}
              </span>
            ))}
          </div>
        </div>
      )}

      <DataState
        loading={loading}
        error={error}
        isEmpty={team.length === 0}
        onRetry={reload}
        emptyText="No employees report to you."
      />

      {!loading && !error && team.length > 0 && (
        <ReportTable<ReportingToEmployee>
          columns={columns}
          rows={team}
          footer={<ReportPagination from={1} to={team.length} total={team.length} />}
        />
      )}
    </div>
  )
}
