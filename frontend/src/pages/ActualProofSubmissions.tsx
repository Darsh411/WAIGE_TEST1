import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import './ActualProofSubmissions.css'

const isSubmitted = false

export default function ActualProofSubmissions() {
  const navigate = useNavigate()

  return (
    <div className="page-enter">
      <PageHeader title="Declared Actual Proof Submissions" />

      <div className="g-card">
        <div className="g-card-body ap-row">
          <div className="ap-field">
            <span className="field-label">Tax Calculation</span>
            <span className="readonly-field">Old Regime</span>
          </div>
          <div className="ap-field">
            <span className="field-label">Financial Year</span>
            <span className="readonly-field">2026-2027</span>
          </div>
          <div className="ap-field">
            <span className="field-label">Declaration Type</span>
            {isSubmitted ? (
              <span className="readonly-field d-mint">SUBMITTED</span>
            ) : (
              <button className="cta-btn" onClick={() => navigate('/payroll/actual-proof-form')}>Submit Proof</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
