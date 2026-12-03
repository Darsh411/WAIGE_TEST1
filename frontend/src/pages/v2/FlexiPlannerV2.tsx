import { useState } from 'react'
import PageHeader from '../../components/PageHeader'
import AppIcon, { type AppIconName } from '../../components/AppIcon'
import DeclarationBlock from '../../components/DeclarationBlock'
import '../../styles/v2-shared.css'
import './FlexiPlannerV2.css'

/* ─── helpers ─── */

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/* ─── static data ─── */

interface CTCComponent {
  id: string
  icon: AppIconName
  name: string
  monthly: number
  annual: number
  currency: string
  arrears: number
  glCode: string
}

const CTC_COMPONENTS: CTCComponent[] = [
  { id: 'basic',   icon: 'wallet',    name: 'Basic',             monthly: 25000,  annual: 300000, currency: 'INR', arrears: 0, glCode: 'GL001' },
  { id: 'hra',     icon: 'house',     name: 'HRA',               monthly: 12500,  annual: 150000, currency: 'INR', arrears: 0, glCode: 'GL002' },
  { id: 'special', icon: 'sparkles',  name: 'Special Allowance', monthly: 8333,   annual: 100000, currency: 'INR', arrears: 0, glCode: 'GL003' },
  { id: 'pf',      icon: 'bank',      name: 'PF Employer',       monthly: 1800,   annual: 21600,  currency: 'INR', arrears: 0, glCode: 'GL004' },
  { id: 'grat',    icon: 'clipboard-list', name: 'Gratuity',    monthly: 1202,   annual: 14423,  currency: 'INR', arrears: 0, glCode: 'GL005' },
  { id: 'med',     icon: 'heart',     name: 'Medical Insurance', monthly: 833,    annual: 10000,  currency: 'INR', arrears: 0, glCode: 'GL006' },
]

interface BreakupItem {
  id: number
  icon: AppIconName
  name: string
  maxAnnual: number
  annualDeclared: number
}

const BREAKUP_INITIAL: BreakupItem[] = [
  { id: 1, icon: 'home',     name: 'Rent',           maxAnnual: 150000, annualDeclared: 0 },
  { id: 2, icon: 'utensils', name: 'Food Coupons',   maxAnnual: 26400,  annualDeclared: 0 },
  { id: 3, icon: 'fuel',     name: 'Fuel Allowance', maxAnnual: 19200,  annualDeclared: 0 },
  { id: 4, icon: 'plane',    name: 'LTA',            maxAnnual: 40000,  annualDeclared: 0 },
  { id: 5, icon: 'phone',    name: 'Telephone',      maxAnnual: 12000,  annualDeclared: 0 },
  { id: 6, icon: 'car',      name: 'Driver Salary',  maxAnnual: 10000,  annualDeclared: 0 },
]

const DECLARATION_TEXT =
  'I hereby declare that the information provided above is true and correct to the best of my knowledge. ' +
  'I understand that any false declaration may result in disciplinary action. ' +
  'The flexi benefit plan selections made here will be effective from the next payroll cycle and ' +
  'cannot be changed until the next declaration window opens.'

const TOTAL_CTC = CTC_COMPONENTS.reduce((sum, r) => sum + r.annual, 0)

/* ─── component ─── */

export default function FlexiPlannerV2() {
  const [breakup, setBreakup] = useState(BREAKUP_INITIAL)
  const [agreed, setAgreed] = useState(false)
  const [ctcModal, setCtcModal] = useState<CTCComponent | null>(null)
  const [breakupModal, setBreakupModal] = useState<BreakupItem | null>(null)
  const [editValue, setEditValue] = useState(0)

  const totalFlexi = breakup.reduce((sum, b) => sum + b.annualDeclared, 0)

  const openBreakupModal = (item: BreakupItem) => {
    setBreakupModal(item)
    setEditValue(item.annualDeclared)
  }

  const saveBreakup = () => {
    if (!breakupModal) return
    const clamped = Math.min(Math.max(editValue, 0), breakupModal.maxAnnual)
    setBreakup((prev) =>
      prev.map((item) =>
        item.id === breakupModal.id ? { ...item, annualDeclared: clamped } : item,
      ),
    )
    setBreakupModal(null)
  }

  const getPercent = (item: BreakupItem) =>
    item.maxAnnual > 0 ? Math.round((item.annualDeclared / item.maxAnnual) * 100) : 0

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Flexi Planner" subtitle="Plan your flexible benefit allocations" />

      {/* Employee info strip */}
      <div className="v2-info-strip">
        <div className="v2-info-cell">
          <span className="v2-info-label">Employee ID</span>
          <span className="v2-info-value">VAGPG3001</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">Employee Name</span>
          <span className="v2-info-value">Mahesh</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">Date of Joining</span>
          <span className="v2-info-value">01/04/2025</span>
        </div>
      </div>

      {/* Hero stats */}
      <div className="v2-hero">
        <div className="v2-hero-card">
          <div className="v2-hero-val v2-hero-val--violet">{fmt(TOTAL_CTC)}</div>
          <div className="v2-hero-label">Total CTC</div>
        </div>
        <div className="v2-hero-card v2-hero-card--mint">
          <div className="v2-hero-val v2-hero-val--mint">{fmt(totalFlexi)}</div>
          <div className="v2-hero-label">Total Flexi</div>
        </div>
        <div className="v2-hero-card">
          <div className="v2-hero-val">6</div>
          <div className="v2-hero-label">Components</div>
        </div>
      </div>

      {/* CTC Components — card list */}
      <div className="v2-section" style={{ marginBottom: 'var(--sp-xl)' }}>
        <div className="v2-section-head">
          <span className="fpv2-section-label">CTC Components</span>
          <span className="v2-card-tag v2-card-tag--mint">Annual</span>
        </div>
        <div className="v2-section-body" style={{ padding: 0 }}>
          <div className="v2-card-list">
            {CTC_COMPONENTS.map((c) => (
              <div
                key={c.id}
                className="v2-card-item"
                onClick={() => setCtcModal(c)}
              >
                <div className="v2-card-icon"><AppIcon name={c.icon} size={18} /></div>
                <div className="v2-card-body">
                  <div className="v2-card-title">{c.name}</div>
                  <div className="v2-card-desc">
                    Monthly: {fmt(c.monthly)} &middot; {c.currency}
                  </div>
                </div>
                <div className="v2-card-end">
                  <span className="v2-card-amount">{fmt(c.annual)}</span>
                  <span className="v2-card-tag v2-card-tag--mint">{c.glCode}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Breakup Components — bento grid */}
      <div className="fpv2-section-label" style={{ marginBottom: '12px' }}>
        Breakup Components
      </div>
      <div className="v2-bento">
        {breakup.map((item) => {
          const pct = getPercent(item)
          return (
            <div
              key={item.id}
              className="v2-bento-card"
              onClick={() => openBreakupModal(item)}
            >
              <div className="v2-bento-top">
                <div className="v2-bento-icon"><AppIcon name={item.icon} size={22} /></div>
                <span className="v2-bento-arrow">&rarr;</span>
              </div>
              <div className="v2-bento-title">{item.name}</div>
              <div className="v2-bento-meta">
                Max: {fmt(item.maxAnnual)} &middot; {pct}% used
              </div>
              <div className="v2-progress">
                <div
                  className="v2-progress-fill v2-progress-fill--mint"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="v2-bento-footer">
                <span className="v2-bento-amount">{fmt(item.annualDeclared)}</span>
                <span className="v2-card-tag v2-card-tag--mint">
                  {fmt(item.maxAnnual / 12)}/mo
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Totals sit in the flow directly above the declaration rather than
          hovering over the page, and the single Submit inside DeclarationBlock
          is the only one — the footer used to carry a second "Submit Plan". */}
      <div className="v2-totals">
        <div className="v2-footer-stat">
          <span className="v2-footer-stat-label">Total CTC</span>
          <span className="v2-footer-stat-value">{fmt(TOTAL_CTC)}</span>
        </div>
        <div className="v2-footer-stat">
          <span className="v2-footer-stat-label">Total Flexi Allocated</span>
          <span className="v2-footer-stat-value v2-footer-stat-value--mint">{fmt(totalFlexi)}</span>
        </div>
      </div>

      {/* Declaration */}
      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Declaration</span>
        </div>
        <DeclarationBlock
          text={DECLARATION_TEXT}
          agreed={agreed}
          onAgreeChange={setAgreed}
          onSubmit={() => {}}
        />
      </div>

      {/* ─── CTC Detail Modal ─── */}
      {ctcModal && (
        <div className="v2-overlay" onClick={() => setCtcModal(null)}>
          <div className="v2-modal" onClick={(e) => e.stopPropagation()}>
            <div className="v2-modal-head">
              <div>
                <div className="v2-modal-title">{ctcModal.name}</div>
                <div className="v2-modal-subtitle">CTC Component Details</div>
              </div>
              <button className="v2-modal-close" onClick={() => setCtcModal(null)}>
                &times;
              </button>
            </div>
            <div className="v2-modal-body">
              <div className="v2-kv-row">
                <span className="v2-kv-label">Component</span>
                <span className="v2-kv-value">{ctcModal.name}</span>
              </div>
              <div className="v2-kv-row">
                <span className="v2-kv-label">Monthly</span>
                <span className="v2-kv-value">{fmt(ctcModal.monthly)}</span>
              </div>
              <div className="v2-kv-row">
                <span className="v2-kv-label">Annual</span>
                <span className="v2-kv-value v2-kv-value--mint">{fmt(ctcModal.annual)}</span>
              </div>
              <div className="v2-kv-row">
                <span className="v2-kv-label">Currency</span>
                <span className="v2-kv-value">{ctcModal.currency}</span>
              </div>
              <div className="v2-kv-row">
                <span className="v2-kv-label">Arrears</span>
                <span className="v2-kv-value">{fmt(ctcModal.arrears)}</span>
              </div>
              <div className="v2-kv-row">
                <span className="v2-kv-label">GL Code</span>
                <span className="v2-kv-value">{ctcModal.glCode}</span>
              </div>
            </div>
            <div className="v2-modal-footer">
              <button className="cta-btn" onClick={() => setCtcModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Breakup Edit Modal ─── */}
      {breakupModal && (
        <div className="v2-overlay" onClick={() => setBreakupModal(null)}>
          <div className="v2-modal" onClick={(e) => e.stopPropagation()}>
            <div className="v2-modal-head">
              <div>
                <div className="v2-modal-title">
                  <AppIcon name={breakupModal.icon} size={16} /> {breakupModal.name}
                </div>
                <div className="v2-modal-subtitle">Adjust your flexi allocation</div>
              </div>
              <button className="v2-modal-close" onClick={() => setBreakupModal(null)}>
                &times;
              </button>
            </div>
            <div className="v2-modal-body">
              <div className="v2-form-grid">
                <div>
                  <label className="field-label">Monthly Limit</label>
                  <div className="readonly-field">{fmt(breakupModal.maxAnnual / 12)}</div>
                </div>
                <div>
                  <label className="field-label">Max Annual Limit</label>
                  <div className="readonly-field">{fmt(breakupModal.maxAnnual)}</div>
                </div>
                <div className="field-full">
                  <label className="field-label">Annual Declared</label>
                  <input
                    type="number"
                    className="form-control"
                    value={editValue || ''}
                    placeholder="0.00"
                    min={0}
                    max={breakupModal.maxAnnual}
                    onChange={(e) => setEditValue(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="field-full fpv2-slider-wrap">
                  <input
                    type="range"
                    className="fpv2-slider"
                    min={0}
                    max={breakupModal.maxAnnual}
                    step={100}
                    value={editValue}
                    onChange={(e) => setEditValue(parseFloat(e.target.value))}
                  />
                  <div className="fpv2-slider-labels">
                    <span>0</span>
                    <span className="fpv2-slider-current">{fmt(editValue)}</span>
                    <span>{fmt(breakupModal.maxAnnual)}</span>
                  </div>
                </div>
              </div>

              {/* allocation summary inside modal */}
              <div className="fpv2-modal-summary">
                <div className="v2-kv-row">
                  <span className="v2-kv-label">Allocated</span>
                  <span className="v2-kv-value v2-kv-value--mint">{fmt(editValue)}</span>
                </div>
                <div className="v2-kv-row">
                  <span className="v2-kv-label">Remaining</span>
                  <span className="v2-kv-value">
                    {fmt(Math.max(breakupModal.maxAnnual - editValue, 0))}
                  </span>
                </div>
                <div className="v2-progress" style={{ marginTop: '8px' }}>
                  <div
                    className="v2-progress-fill v2-progress-fill--mint"
                    style={{
                      width: `${breakupModal.maxAnnual > 0 ? Math.min((editValue / breakupModal.maxAnnual) * 100, 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="v2-modal-footer">
              <button
                className="cta-btn fpv2-btn-secondary"
                onClick={() => setBreakupModal(null)}
              >
                Cancel
              </button>
              <button className="cta-btn" onClick={saveBreakup}>
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
