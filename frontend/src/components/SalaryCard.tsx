import './SalaryCard.css'

interface SalaryCardProps {
  title: string
  month: string
  lopLopr: string
  arrearDays: number | string
  payableDays: number | string
}

export default function SalaryCard({
  title,
  month,
  lopLopr,
  arrearDays,
  payableDays,
}: SalaryCardProps) {
  return (
    <div className="salary-card">
      <div className="salary-card-head">
        <span className="salary-card-label">{title}</span>
      </div>
      <div className="salary-card-body">
        <div className="salary-metric">
          <span className="metric-dot dot-violet" />
          <div>
            <div className="metric-key">Salary Month</div>
            <div className="metric-val accent-violet">{month}</div>
          </div>
        </div>
        <div className="salary-metric">
          <span className="metric-dot dot-amber" />
          <div>
            <div className="metric-key">LOP / LOPR</div>
            <div className="metric-val">{lopLopr}</div>
          </div>
        </div>
        <div className="salary-metric">
          <span className="metric-dot dot-rose" />
          <div>
            <div className="metric-key">Arrear Days</div>
            <div className="metric-val">{arrearDays}</div>
          </div>
        </div>
        <div className="salary-metric">
          <span className="metric-dot dot-mint" />
          <div>
            <div className="metric-key">Payable Days</div>
            <div className="metric-val">{payableDays}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
