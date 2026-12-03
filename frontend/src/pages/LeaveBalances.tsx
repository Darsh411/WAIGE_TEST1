import { useEmployee } from '../context/employee-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import DataState from '../components/DataState'
import type { LeaveBalanceItem } from '../types/employee'
import './LeaveBalances.css'
import PageLoader from '../components/PageLoader'

// ISO date (yyyy-mm-dd) for the leave-balance "as on" query param.
const toIsoDate = (d: Date) => d.toISOString().slice(0, 10)

// Derive a compact badge (e.g. "Earned Leave" -> "EL") from the leave name.
const shortCode = (desc: string) =>
  desc
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase()

export default function LeaveBalances() {
  const { employeeId } = useEmployee()
  const asOn = toIsoDate(new Date())

  const { data, loading, error, reload } = useApiResource<LeaveBalanceItem[]>(
    () =>
      employeeService.leaveBalance({
        char_employeeid: employeeId as string,
        reqdate_asondate: asOn,
      }),
    [employeeId, asOn],
    Boolean(employeeId)
  )

  const today = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })

  const balances = data ?? []

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="leave-balances">
      <div className="view-head">
        <h1 className="view-title">Leave Balances</h1>
        <span className="lb-date-badge">As on {today}</span>
      </div>

      <DataState
        loading={loading}
        error={error}
        isEmpty={balances.length === 0}
        onRetry={reload}
        emptyText="No leave balances found."
      />

      {!loading && !error && balances.length > 0 && (
        <div className="lb-list">
          {balances.map((b) => {
            const total = b.lv_opening + b.lv_accrual - b.lv_encashment
            const pct = total > 0 ? ((total - b.lv_taken) / total) * 100 : 0
            const code = shortCode(b.leavedesc_actual)

            return (
              <div key={`${code}-${b.leavedesc_actual}`} className="lb-row-card">
                {/* Left: identity */}
                <div className="lb-left">
                  <div className="lb-badge">{code}</div>
                  <div className="lb-info">
                    <div className="lb-name">{b.leavedesc_actual}</div>
                    <div className="lb-bar-track">
                      <div className="lb-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>

                {/* Right: stats */}
                <div className="lb-right">
                  <div className="lb-pill">
                    <span className="lb-pill-val">{b.lv_opening}</span>
                    <span className="lb-pill-key">Opening</span>
                  </div>
                  <div className="lb-pill">
                    <span className="lb-pill-val lb-mint">+{b.lv_accrual}</span>
                    <span className="lb-pill-key">Accrual</span>
                  </div>
                  <div className="lb-pill">
                    <span className="lb-pill-val">{b.lv_encashment}</span>
                    <span className="lb-pill-key">Encashed</span>
                  </div>
                  <div className="lb-pill">
                    <span className="lb-pill-val lb-rose">-{Math.abs(b.lv_taken)}</span>
                    <span className="lb-pill-key">Taken</span>
                  </div>
                  <div className="lb-pill lb-pill-highlight">
                    <span className="lb-pill-val lb-balance">{b.balance}</span>
                    <span className="lb-pill-key">Balance</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
