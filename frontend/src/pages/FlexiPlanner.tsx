import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import AppIcon from '../components/AppIcon'
import DeclarationBlock from '../components/DeclarationBlock'
import './FlexiPlanner.css'

const CTC_DETAILS = [
  { label: 'CTC', annual: 1800000, monthly: 150000, from: '01/04/2025', to: '31/03/2026', prorated: 1800000 },
  { label: 'Fixed CTC Payable for the year - A', annual: 0, monthly: 0, from: '', to: '', prorated: 1800000 },
  { label: 'Fixed Components - B', annual: 0, monthly: 0, from: '', to: '', prorated: 1140000 },
  { label: 'Fixed Retirals - C', annual: 0, monthly: 0, from: '', to: '', prorated: 86400 },
  { label: 'FBP for the Year (A-(B+C))', annual: 0, monthly: 0, from: '', to: '', prorated: 573600 },
]

const BREAKUP_INITIAL = [
  { id: 1, type: 'Flexi Benefit Reimbursements', component: 'Medical Allowance', maxAnnual: 72000, existingMonthly: 0, existingAnnual: 0, paidTillDate: 0, planEffective: '01/04/2025', currentMonthly: 0, annualPlan: 0, extra: 0 },
  { id: 2, type: 'Flexi Benefit Reimbursements', component: 'Telephone Allowance', maxAnnual: 24000, existingMonthly: 0, existingAnnual: 0, paidTillDate: 0, planEffective: '01/04/2025', currentMonthly: 2000, annualPlan: 24000, extra: 0 },
  { id: 3, type: 'Balancing Components', component: 'Special Allowance', maxAnnual: 0, existingMonthly: 0, existingAnnual: 0, paidTillDate: 473220, planEffective: '01/04/2025', currentMonthly: 45800, annualPlan: 549600, extra: 0 },
]

const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const DECLARATION_TEXT =
  'If an employee has opted New Tax Regime, then exemptions [under Sec 10 of Income Tax Act, 1961] related to Leave Travel Allowance under sec 10(5), House Rent Allowance under sec 10(13A), and Certain Allowance [if any, as part of salary structure] under section 10(14) like Children Education Allowance, Hostel Allowance etc., will not be provided. In addition, as per the CBDT amendments vide Notification No. 38/2020 June, 2020, no tax exemption on Food Coupons / Lunch Coupons / Meal Card / Meal Voucher Reimbursements will be provided in case New Tax Regime has been opted. This means the entire amount of Food Coupon Reimbursements will be added as Perquisite [under Sec 17(2) of Income Tax Act, 1961] to the Taxable Income for the Financial Year and will be taxed accordingly.'

export default function FlexiPlanner() {
  const [breakup, setBreakup] = useState(BREAKUP_INITIAL)
  const [agreed, setAgreed] = useState(false)
  const [openSections, setOpenSections] = useState<Set<string>>(new Set())

  const toggle = (key: string) =>
    setOpenSections((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })

  const updateField = (id: number, field: string, value: number) => {
    setBreakup((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        const updated = { ...r, [field]: value }
        if (field === 'currentMonthly') updated.annualPlan = value * 12
        return updated
      })
    )
  }

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Flexi Planner" />

      {/* Employee info strip */}
      <div className="di-strip">
        <div className="di-strip-item">
          <span className="di-strip-label">Employee ID</span>
          <span className="di-strip-value">VAGPG3001</span>
        </div>
        <div className="di-strip-item">
          <span className="di-strip-label">Employee Name</span>
          <span className="di-strip-value">Mahesh</span>
        </div>
        <div className="di-strip-item">
          <span className="di-strip-label">Date of Joining</span>
          <span className="di-strip-value">01/04/2025</span>
        </div>
      </div>

      {/* Accordion sections */}
      <div className="di-accordion">
        {/* CTC Details */}
        <div className={`di-panel${openSections.has('ctc') ? ' di-panel--open' : ''}`}>
          <button className="di-panel-header" onClick={() => toggle('ctc')}>
            <span className="di-panel-icon"><AppIcon name="bar-chart" size={18} /></span>
            <span className="di-panel-title">CTC Details</span>
            {!openSections.has('ctc') && (
              <span className="di-panel-summary">CTC ₹{fmt(1800000)}</span>
            )}
            <span className={`di-panel-chevron${openSections.has('ctc') ? ' open' : ''}`}>›</span>
          </button>
          {openSections.has('ctc') && (
            <div className="di-panel-body">
              <div className="fp-ctc-list">
                <div className="fp-ctc-header">
                  <span className="fp-ctc-h-desc">Description</span>
                  <span className="fp-ctc-h-col">Annual CTC</span>
                  <span className="fp-ctc-h-col">Monthly CTC</span>
                  <span className="fp-ctc-h-col">From</span>
                  <span className="fp-ctc-h-col">To</span>
                  <span className="fp-ctc-h-col">Prorated CTC</span>
                </div>
                {CTC_DETAILS.map((row, i) => (
                  <div key={i} className={`fp-ctc-row${i === 0 ? ' fp-ctc-row--primary' : ''}`}>
                    <span className="fp-ctc-desc">{row.label}</span>
                    <span className="fp-ctc-val">{row.annual ? fmt(row.annual) : '—'}</span>
                    <span className="fp-ctc-val">{row.monthly ? fmt(row.monthly) : '—'}</span>
                    <span className="fp-ctc-val fp-ctc-date">{row.from || '—'}</span>
                    <span className="fp-ctc-val fp-ctc-date">{row.to || '—'}</span>
                    <span className="fp-ctc-val fp-ctc-prorated">{fmt(row.prorated)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Breakup Details */}
        <div className={`di-panel${openSections.has('breakup') ? ' di-panel--open' : ''}`}>
          <button className="di-panel-header" onClick={() => toggle('breakup')}>
            <span className="di-panel-icon"><AppIcon name="clipboard-list" size={18} /></span>
            <span className="di-panel-title">Breakup Details</span>
            {!openSections.has('breakup') && (
              <span className="di-panel-summary">{breakup.length} components</span>
            )}
            <span className={`di-panel-chevron${openSections.has('breakup') ? ' open' : ''}`}>›</span>
          </button>
          {openSections.has('breakup') && (
            <div className="di-panel-body">
              <div className="fp-breakup">
                {breakup.map((row) => (
                  <div key={row.id} className="fp-breakup-card">
                    <div className="fp-breakup-head">
                      <div>
                        <span className="fp-breakup-component">{row.component}</span>
                        <span className="fp-breakup-type">{row.type}</span>
                      </div>
                      {row.maxAnnual > 0 && (
                        <span className="fp-breakup-max">Max: ₹{fmt(row.maxAnnual)}</span>
                      )}
                    </div>
                    <div className="fp-breakup-grid">
                      <div className="fp-breakup-field">
                        <span className="fp-breakup-label">Existing Monthly</span>
                        <span className="fp-breakup-readonly">{fmt(row.existingMonthly)}</span>
                      </div>
                      <div className="fp-breakup-field">
                        <span className="fp-breakup-label">Existing Annual</span>
                        <span className="fp-breakup-readonly">{fmt(row.existingAnnual)}</span>
                      </div>
                      <div className="fp-breakup-field">
                        <span className="fp-breakup-label">Paid Till Date</span>
                        <span className="fp-breakup-readonly">{fmt(row.paidTillDate)}</span>
                      </div>
                      <div className="fp-breakup-field">
                        <span className="fp-breakup-label">Plan Effective</span>
                        <span className="fp-breakup-readonly">{row.planEffective}</span>
                      </div>
                      <div className="fp-breakup-field fp-breakup-field--edit">
                        <span className="fp-breakup-label">Current FBP (Monthly)</span>
                        <input
                          type="number"
                          className="form-control fp-edit-input"
                          value={row.currentMonthly}
                          onChange={(e) => updateField(row.id, 'currentMonthly', parseFloat(e.target.value) || 0)}
                        />
                      </div>
                      <div className="fp-breakup-field">
                        <span className="fp-breakup-label">Annual Plan</span>
                        <span className="fp-breakup-highlight">{fmt(row.annualPlan)}</span>
                      </div>
                      <div className="fp-breakup-field fp-breakup-field--edit">
                        <span className="fp-breakup-label">Additional</span>
                        <input
                          type="number"
                          className="form-control fp-edit-input"
                          value={row.extra}
                          onChange={(e) => updateField(row.id, 'extra', parseFloat(e.target.value) || 0)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Declaration */}
      <div className="g-card">
        <div className="g-card-head"><span className="g-card-label">Declaration</span></div>
        <DeclarationBlock text={DECLARATION_TEXT} agreed={agreed} onAgreeChange={setAgreed} onSubmit={() => {}} />
      </div>
    </div>
  )
}
