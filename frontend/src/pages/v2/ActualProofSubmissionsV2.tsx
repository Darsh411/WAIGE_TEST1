import { useNavigate } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import PageHeader from '../../components/PageHeader'
import '../../styles/v2-shared.css'

export default function ActualProofSubmissionsV2() {
  const navigate = useNavigate()

  return (
    <div className="page-enter">
      {/* Primary CTA moved from the info strip's "Status" cell to the header
          badge slot — see InvestmentDeclarationsV2 for the rationale. Same
          shape so the two pages read consistently. */}
      <PageHeader
        title="Declared Actual Proof Submissions"
        badge={
          // marginLeft: auto pushes the CTA to the far right of the header
          // row, opposite the AssistantFab. See InvestmentDeclarationsV2 for
          // the same treatment.
          <button
            className="cta-btn cta-btn--icon"
            style={{ marginLeft: 'auto' }}
            onClick={() => navigate('/payroll/actual-proof-form')}
          >
            Submit Proof
            <AppIcon name="arrow-right" size={16} />
          </button>
        }
      />
      <div className="v2-section">
        <div className="v2-section-body">
          <div className="v2-info-strip">
            <div className="v2-info-cell">
              <span className="v2-info-label">Tax Calculation</span>
              <span className="v2-info-value">FY 2025-2026</span>
            </div>
            <div className="v2-info-cell">
              <span className="v2-info-label">Financial Year</span>
              <span className="v2-info-value">2025-2026</span>
            </div>
            <div className="v2-info-cell">
              <span className="v2-info-label">Status</span>
              <span className="v2-info-value">Pending</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
