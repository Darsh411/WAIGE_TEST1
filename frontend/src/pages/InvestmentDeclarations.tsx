import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import './InvestmentDeclarations.css'

const isDeclared = false

export default function InvestmentDeclarations() {
  const navigate = useNavigate()

  return (
    <div className="page-enter">
      <PageHeader title="My Investment Declarations" />

      <div className="g-card">
        <div className="g-card-body id-row">
          <div className="id-field">
            <span className="field-label">Tax Calculation</span>
            <span className="readonly-field">Old Regime</span>
          </div>
          <div className="id-field">
            <span className="field-label">Financial Year</span>
            <span className="readonly-field">2026-2027</span>
          </div>
          <div className="id-field">
            <span className="field-label">Declaration Type</span>
            {isDeclared ? (
              <span className="readonly-field d-mint">DECLARED</span>
            ) : (
              <button className="cta-btn" onClick={() => navigate('/payroll/declare-investments')}>
                Declare
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
