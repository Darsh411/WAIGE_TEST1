import { useNavigate } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import PageHeader from '../../components/PageHeader'
import PageLoader from '../../components/PageLoader'
import DataState from '../../components/DataState'
import { useApiResource } from '../../hooks/useApiResource'
import { useEmployee } from '../../context/employee-context'
import { employeeService } from '../../services/employee.service'
import type { MyInvestmentDeclarationItem } from '../../types/employee'
import { pickString } from '../../utils/apiFields'
import '../../styles/v2-shared.css'

interface Declaration {
  // null = the API didn't send this field, which renders as '—' rather than
  // an invented regime or status.
  regime: string | null
  financialYear: string | null
  status: string | null
}

/* Map an API record onto the strip.
 *
 * The response columns are not documented, so each field is read through a
 * candidate list plus a shape pattern — see utils/apiFields.ts. Add a name to
 * the relevant list when the live spelling turns out to differ; nothing else
 * needs to change.
 */
const toDeclaration = (r: MyInvestmentDeclarationItem): Declaration => ({
  regime: pickString(
    r,
    ['tax_calculation', 'tax_regime', 'regime', 'regime_type', 'calculation_type'],
    /^(tax)?(regime|calculation)(type|name)?$/
  ),
  financialYear: pickString(
    r,
    ['reqyearyear_finanacialyearcode', 'financial_year', 'pfinancial_year', 'fin_year', 'fyear'],
    /^p?fin(ancial|anacial)?year(code)?$/
  ),
  status: pickString(
    r,
    ['status', 'declaration_type', 'declaration_status', 'decl_status', 'doc_status'],
    /^(decl|declaration|doc)?(status|type)$/
  ),
})

export default function InvestmentDeclarationsV2() {
  const navigate = useNavigate()
  const { branchId, employeeMainId, financialYear, loading: contextLoading } =
    useEmployee()

  // All three scope params must be resolved before firing, hence the enabled
  // flag.
  const ready =
    branchId !== null && employeeMainId !== null && Boolean(financialYear)
  const { data, loading, error, reload } = useApiResource<
    MyInvestmentDeclarationItem[]
  >(
    () =>
      employeeService.myInvestmentDeclarations({
        num_branchid: branchId as number,
        reqyearyear_finanacialyearcode: financialYear as string,
        num_employeemainid: employeeMainId as number,
      }),
    [branchId, employeeMainId, financialYear],
    ready
  )

  if (contextLoading || loading) return <PageLoader />

  const declarations = (data ?? []).map(toDeclaration)
  // No rows means nothing has been declared for the year — still one strip,
  // so the page says so instead of going blank. Without the scope params the
  // request never ran, so the status is unknown rather than "Not declared".
  const strips: Declaration[] =
    declarations.length > 0
      ? declarations
      : [{ regime: null, financialYear, status: ready ? 'Not declared' : null }]

  return (
    <div className="page-enter">
      {/* Primary CTA lives in the header badge slot rather than the
          bottom-right of the info strip. Two reasons:
            1. The AssistantFab is anchored bottom-right of the viewport
               and was landing on top of the button on short pages.
            2. Cramming a button under a "Status" label read as a form field,
               not the page's main action. The header slot makes it obvious. */}
      <PageHeader
        title="My Investment Declarations"
        badge={
          // marginLeft: auto pushes the CTA to the far right of the header
          // row, opposite the AssistantFab (bottom-right). Keeps this local
          // to the page so PageHeader stays generic for callers that use
          // `badge` for chips/counters.
          <button
            className="cta-btn cta-btn--icon"
            style={{ marginLeft: 'auto' }}
            onClick={() => navigate('/payroll/declare-investments')}
          >
            Declare Investments
            <AppIcon name="arrow-right" size={16} />
          </button>
        }
      />
      <div className="v2-section">
        <div className="v2-section-body">
          {error ? (
            <DataState loading={false} error={error} onRetry={reload} />
          ) : (
            strips.map((d, i) => (
              <div className="v2-info-strip" key={i}>
                <div className="v2-info-cell">
                  <span className="v2-info-label">Tax Calculation</span>
                  <span className="v2-info-value">{d.regime ?? '—'}</span>
                </div>
                <div className="v2-info-cell">
                  <span className="v2-info-label">Financial Year</span>
                  <span className="v2-info-value">
                    {d.financialYear ?? financialYear ?? '—'}
                  </span>
                </div>
                <div className="v2-info-cell">
                  <span className="v2-info-label">Status</span>
                  <span className="v2-info-value">{d.status ?? '—'}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
