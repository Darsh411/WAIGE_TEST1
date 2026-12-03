import PageHeader from '../../components/PageHeader'
import AppIcon, { type AppIconName } from '../../components/AppIcon'
import '../../styles/v2-shared.css'
import './DashboardV2.css'

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })

const NET_PAY = 43966

const LEAVES = [
  { type: 'Casual Leave', total: 12, used: 3, color: 'violet' },
  { type: 'Sick Leave', total: 6, used: 1, color: 'amber' },
  { type: 'Earned Leave', total: 15, used: 0, color: 'mint' },
  { type: 'Comp Off', total: 2, used: 0, color: 'rose' },
]

const TOTAL_LEAVE = LEAVES.reduce((s, l) => s + (l.total - l.used), 0)

const ATTENDANCE = {
  present: 20,
  absent: 1,
  wfh: 3,
  late: 1,
  holidays: 2,
  total: 27,
}

const ANNOUNCEMENTS = [
  { id: '1', title: 'Investment Proof Submission Deadline', date: 'Jul 15, 2026', type: 'deadline' as const, desc: 'Submit actual proofs for FY 2025-26 tax declarations.' },
  { id: '2', title: 'Flexi Benefit Selection Window', date: 'Jul 01 – Jul 10, 2026', type: 'info' as const, desc: 'Choose your flexi components for Q2.' },
  { id: '3', title: 'Salary Revision Effective', date: 'Aug 01, 2026', type: 'success' as const, desc: 'Annual salary revisions will be reflected in August payslip.' },
]

const CELEBRATIONS: {
  name: string
  event: string
  date: string
  icon: AppIconName
}[] = [
  { name: 'Priya Sharma', event: 'Birthday', date: 'Jul 02', icon: 'cake' },
  { name: 'Rahul Verma', event: '3 Years',  date: 'Jul 05', icon: 'party' },
  { name: 'Anita Desai', event: 'Birthday', date: 'Jul 12', icon: 'cake' },
  { name: 'Karan Patel', event: '5 Years',  date: 'Jul 18', icon: 'party' },
]

export default function DashboardV2() {
  const attendancePct = Math.round((ATTENDANCE.present / ATTENDANCE.total) * 100)

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Dashboard" subtitle="June 2026" />

      {/* ── Hero Stats ── */}
      <div className="dbv2-hero">
        <div className="dbv2-hero-card dbv2-hero-card--mint">
          <span className="dbv2-hero-val">₹{fmt(NET_PAY)}</span>
          <span className="dbv2-hero-label">Net Pay</span>
          <span className="dbv2-hero-badge dbv2-hero-badge--mint">Paid</span>
        </div>
        <div className="dbv2-hero-card dbv2-hero-card--violet">
          <span className="dbv2-hero-val">{attendancePct}%</span>
          <span className="dbv2-hero-label">Attendance</span>
          <span className="dbv2-hero-sub">{ATTENDANCE.present}/{ATTENDANCE.total} days</span>
        </div>
        <div className="dbv2-hero-card dbv2-hero-card--amber">
          <span className="dbv2-hero-val">{TOTAL_LEAVE}</span>
          <span className="dbv2-hero-label">Leaves Available</span>
          <span className="dbv2-hero-sub">of {LEAVES.reduce((s, l) => s + l.total, 0)} total</span>
        </div>
        <div className="dbv2-hero-card dbv2-hero-card--rose">
          <span className="dbv2-hero-val">{ANNOUNCEMENTS.length}</span>
          <span className="dbv2-hero-label">Announcements</span>
          <span className="dbv2-hero-sub">action needed</span>
        </div>
      </div>

      {/* ── Announcements ── */}
      <div className="dbv2-announcements">
        <div className="dbv2-section-title">Announcements & Deadlines</div>
        <div className="v2-card-list">
          {ANNOUNCEMENTS.map((a) => (
            <div key={a.id} className="v2-card-item v2-card-item--static">
              <div className={`v2-card-icon dbv2-ann-icon--${a.type}`}>
                <AppIcon
                  name={a.type === 'deadline' ? 'clock' : a.type === 'info' ? 'clipboard-list' : 'check-circle'}
                  size={18}
                />
              </div>
              <div className="v2-card-body">
                <span className="v2-card-title">{a.title}</span>
                <span className="v2-card-desc">{a.desc}</span>
              </div>
              <div className="v2-card-end">
                <span className={`v2-card-tag ${a.type === 'deadline' ? 'v2-card-tag--rose' : a.type === 'info' ? 'v2-card-tag--amber' : 'v2-card-tag--mint'}`}>
                  {a.date}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Bottom: Leave + Attendance + Celebrations ── */}
      <div className="dbv2-bottom-row">
        {/* Leave Balance */}
        <div className="dbv2-card-wrap">
          <div className="dbv2-section-title">Leave Balance</div>
          <div className="dbv2-leave-rows">
            {LEAVES.map((lv) => (
              <div key={lv.type} className="dbv2-leave-row">
                <div className="dbv2-leave-ring-wrap">
                  <svg className="dbv2-leave-ring" viewBox="0 0 36 36">
                    <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--faint)" strokeWidth="3" />
                    <circle
                      cx="18" cy="18" r="15.9" fill="none"
                      strokeWidth="3"
                      strokeDasharray={`${((lv.total - lv.used) / lv.total) * 100} 100`}
                      strokeLinecap="round"
                      className={`dbv2-leave-ring-fill dbv2-leave-ring-fill--${lv.color}`}
                      transform="rotate(-90 18 18)"
                    />
                  </svg>
                  <span className="dbv2-leave-ring-num">{lv.total - lv.used}</span>
                </div>
                <div className="dbv2-leave-info">
                  <span className="dbv2-leave-type">{lv.type}</span>
                  <span className="dbv2-leave-detail">{lv.used} used of {lv.total}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Attendance */}
        <div className="dbv2-card-wrap">
          <div className="dbv2-section-title">Attendance — June 2026</div>
          <div className="dbv2-att-center">
            <div className="dbv2-att-ring-wrap">
              <svg className="dbv2-att-ring" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--faint)" strokeWidth="3.5" />
                <circle
                  cx="18" cy="18" r="15.9" fill="none"
                  stroke="var(--mint)"
                  strokeWidth="3.5"
                  strokeDasharray={`${attendancePct} 100`}
                  strokeLinecap="round"
                  transform="rotate(-90 18 18)"
                />
              </svg>
              <span className="dbv2-att-ring-pct">{attendancePct}%</span>
            </div>
          </div>
          <div className="dbv2-att-grid">
            <div className="dbv2-att-stat">
              <span className="dbv2-att-stat-val dbv2-att-stat-val--mint">{ATTENDANCE.present}</span>
              <span className="dbv2-att-stat-lbl">Present</span>
            </div>
            <div className="dbv2-att-stat">
              <span className="dbv2-att-stat-val dbv2-att-stat-val--rose">{ATTENDANCE.absent}</span>
              <span className="dbv2-att-stat-lbl">Absent</span>
            </div>
            <div className="dbv2-att-stat">
              <span className="dbv2-att-stat-val dbv2-att-stat-val--violet">{ATTENDANCE.wfh}</span>
              <span className="dbv2-att-stat-lbl">WFH</span>
            </div>
            <div className="dbv2-att-stat">
              <span className="dbv2-att-stat-val dbv2-att-stat-val--amber">{ATTENDANCE.late}</span>
              <span className="dbv2-att-stat-lbl">Late</span>
            </div>
            <div className="dbv2-att-stat">
              <span className="dbv2-att-stat-val">{ATTENDANCE.holidays}</span>
              <span className="dbv2-att-stat-lbl">Holidays</span>
            </div>
          </div>
        </div>

        {/* Celebrations */}
        <div className="dbv2-card-wrap">
          <div className="dbv2-section-title">Celebrations</div>
          <div className="v2-card-list">
            {CELEBRATIONS.map((c) => (
              <div key={c.name} className="v2-card-item v2-card-item--static">
                <div className="v2-card-icon"><AppIcon name={c.icon} size={18} /></div>
                <div className="v2-card-body">
                  <span className="v2-card-title">{c.name}</span>
                  <span className="v2-card-desc">{c.event}</span>
                </div>
                <div className="v2-card-end">
                  <span className="v2-card-tag v2-card-tag--violet">{c.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
