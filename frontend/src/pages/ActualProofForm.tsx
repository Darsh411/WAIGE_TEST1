import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import AppIcon, { type AppIconName } from '../components/AppIcon'
import DeclarationBlock from '../components/DeclarationBlock'
import FileDropZone from '../components/FileDropZone'
import './DeclareInvestments.css'

/* ═══════════════════════════════════════════
   Data
   ═══════════════════════════════════════════ */

const PAYMENT_MODES = ['Cash', 'Bank', 'Cheque', 'Debit/Credit Card', 'Digital Payment', 'Bank Transfer', 'Cash Payment']
const CITIES = ['Bengaluru', 'Mumbai', 'Chennai', 'Delhi', 'Hyderabad']
const STATES = ['Karnataka', 'Maharashtra', 'Tamil Nadu', 'Delhi', 'Telangana', 'Kerala']

const SECTION_80C_PROOF = [
  { particular: 'Contribution to Pension Fund', maxLimit: '150000.00' },
  { particular: 'New Pension Scheme - Employee Contribution', maxLimit: '150000.00' },
  { particular: '80CCD - Atal Pension Yojana - Employee Contribution', maxLimit: '150000.00' },
  { particular: '80CCD - NPS Tier 1 - Employee Contribution', maxLimit: '150000.00' },
  { particular: 'Additional NPS - Employee Contribution', maxLimit: '50000.00' },
  { particular: '80CCD1B - Atal Pension Yojana - Employee Contribution', maxLimit: '50000.00' },
  { particular: '80CCD1B - Additional NPS Tier 1 - Employee Contribution', maxLimit: '50000.00' },
  { particular: 'Senior Citizen Savings Scheme', maxLimit: '150000.00' },
  { particular: '5 Year Time Deposit in Post Office', maxLimit: '150000.00' },
  { particular: '5 Year Deposit under Senior Citizen Saving Scheme', maxLimit: '150000.00' },
  { particular: 'Provident Fund', maxLimit: '150000.00' },
  { particular: 'Housing Loan - Principal Re-payment', maxLimit: '150000.00' },
  { particular: 'Infrastructure Bonds', maxLimit: '150000.00' },
  { particular: 'Mutual Funds', maxLimit: '150000.00' },
  { particular: 'National Savings Certificate', maxLimit: '150000.00' },
  { particular: 'Public Provident Fund', maxLimit: '150000.00' },
  { particular: 'Life Insurance Premium', maxLimit: '150000.00' },
  { particular: 'Mutual Fund (ELSS)', maxLimit: '150000.00' },
  { particular: 'ULIP', maxLimit: '150000.00' },
  { particular: 'Tuition fees', maxLimit: '150000.00' },
  { particular: 'Stamp Duty & Registration for House Property', maxLimit: '150000.00' },
  { particular: 'Deposit in Sukanya Samriddhi', maxLimit: '150000.00' },
  { particular: 'Deferred Annuity', maxLimit: '150000.00' },
  { particular: 'Equity Linked Savings Scheme', maxLimit: '150000.00' },
  { particular: 'Term Deposit with a Bank (5 years)', maxLimit: '150000.00' },
  { particular: 'Subscription to notified bonds of NABARD', maxLimit: '150000.00' },
  { particular: 'Contribution to NHB', maxLimit: '150000.00' },
  { particular: 'Annuity Plan of LIC or Other Insurer', maxLimit: '150000.00' },
  { particular: 'Subscription to Units of Notified Mutual Fund', maxLimit: '150000.00' },
  { particular: 'Voluntary PF Input', maxLimit: '150000.00' },
  { particular: 'Loss on House Property - Let Out', maxLimit: 'No Limit' },
  { particular: 'Children Education Tuition fees', maxLimit: '150000.00' },
  { particular: 'Fixed Deposit Scheme (Block Period of 5 yrs)', maxLimit: '150000.00' },
  { particular: 'Sukanya Samriddhi Account Deposit Scheme', maxLimit: '150000.00' },
  { particular: 'Interest from Savings A/c / Interest from Deposits', maxLimit: '10000.00' },
  { particular: 'NSC interest income', maxLimit: 'No Limit' },
  { particular: 'Housing property income', maxLimit: 'No Limit' },
  { particular: 'Income on Provident Fund', maxLimit: 'No Limit' },
]

const SECTION_OTHER_PROOF = [
  { particular: 'Medical Insurance for Parents', maxLimit: '50000.00' },
  { particular: 'Medical Insurance for Parents (<60yrs) - With Insurance', maxLimit: '25000.00' },
  { particular: 'Medical Insurance for Parents (>=60yrs) - With Insurance', maxLimit: '50000.00' },
  { particular: 'Medical Insurance for Parents (>=60yrs) - Without', maxLimit: '50000.00' },
  { particular: 'Medical Insurance - Self / Spouse / Children', maxLimit: '50000.00' },
  { particular: 'Medical Insurance - Self / Spouse / Children (<60 yrs)', maxLimit: '25000.00' },
  { particular: 'Medical Insurance - Self / Spouse / Children (>=60 yrs)', maxLimit: '50000.00' },
  { particular: 'Donation to Political Party 80GG', maxLimit: 'No Limit' },
  { particular: 'Donation to Political Party', maxLimit: 'No Limit' },
  { particular: '80U-Permanent Physical Disability - Including blindness', maxLimit: '125000.00' },
  { particular: '80U-Permanent Physical Disability is >= 40% &', maxLimit: '75000.00' },
  { particular: '80U-Permanent Physical Disability is >= 80%', maxLimit: '125000.00' },
  { particular: 'Dependent Handicapped (>=40% & <80%)', maxLimit: '75000.00' },
  { particular: 'Dependent Handicapped (>=80%)', maxLimit: '125000.00' },
  { particular: 'Interest on loan for higher education', maxLimit: 'No Limit' },
  { particular: 'Rajiv Gandhi Equity Saving Scheme', maxLimit: '50000.00' },
  { particular: 'Donation to approved fund 80G (50%)', maxLimit: 'No Limit' },
  { particular: 'Donation to approved fund 80G (100%)', maxLimit: 'No Limit' },
  { particular: 'Rent paid u/s 80GG', maxLimit: '60000.00' },
  { particular: 'Deduction u/s 80GGA', maxLimit: 'No Limit' },
  { particular: 'Deduction u/s 80GGC', maxLimit: 'No Limit' },
  { particular: 'Deduction u/s 80RRB', maxLimit: '300000.00' },
  { particular: 'Deduction in respect of rent u/s 80GG', maxLimit: 'No Limit' },
  { particular: 'Donations for scientific research & rural devp', maxLimit: 'No Limit' },
  { particular: 'Interest on deposits in savings account', maxLimit: '10000.00' },
  { particular: 'Interest on deposits in savings account-SC', maxLimit: '50000.00' },
  { particular: 'Provision (ii) TO Section 17(2)', maxLimit: 'No Limit' },
  { particular: 'Medical Treatment for Specific Disease', maxLimit: '40000.00' },
  { particular: 'Section 80 DDB benefit for senior citizen', maxLimit: '100000.00' },
  { particular: 'Section 80 DDB benefit for Very Senior Citizen', maxLimit: '100000.00' },
]

const INCOME_OTHER_PROOF = [
  { particular: 'Income From Other Sources' },
  { particular: 'NSC Interest' },
  { particular: 'Income From House Property' },
  { particular: 'Interest On PF Account' },
  { particular: 'Interest On Deposit On Savings Bank Account' },
]

const TAX_CALCULATOR = [
  { particular: 'Gross Salary', newRegime: 2123352, oldRegime: 2123352 },
  { particular: 'Less: Section 10 Exemptions', newRegime: 0, oldRegime: 0 },
  { particular: 'Net Salary', newRegime: 2123352, oldRegime: 2123352 },
  { particular: 'Less: Deduction U/s 16 (Standard Deduction, Prof.Tax)', newRegime: 75000, oldRegime: 52400 },
  { particular: 'Net Taxable Salary', newRegime: 2048352, oldRegime: 2070952 },
  { particular: 'Less: Loss On House Property', newRegime: 0, oldRegime: 0 },
  { particular: 'Add: Other Income/Income from House on Property', newRegime: 0, oldRegime: 0 },
  { particular: 'Gross Total Income', newRegime: 2048352, oldRegime: 2070952 },
  { particular: 'Less: Deduction Under Chapter VI A', newRegime: 0, oldRegime: 21600 },
  { particular: 'Taxable Income (Rounded)', newRegime: 2048360, oldRegime: 2049360 },
  { particular: 'Tax Payable on Total Income', newRegime: 212090, oldRegime: 427308 },
  { particular: 'Less: Section 87A', newRegime: 0, oldRegime: 0 },
  { particular: 'Net Tax Payable after Section 87A relief', newRegime: 212090, oldRegime: 427308 },
  { particular: 'Add: Surcharge', newRegime: 0, oldRegime: 0 },
  { particular: 'Add: Cess', newRegime: 8484, oldRegime: 17092 },
  { particular: 'Total Tax Payable', newRegime: 220574, oldRegime: 444400 },
]

interface RentRow {
  id: string
  fromDate: string
  toDate: string
  declaredRent: number
  rentPerMonth: number
  periodRent: number
  remarks: string
  mode: string
  address: string
  state: string
  city: string
  metro: string
  landlordName: string
  landlordPan: string
  landlordAddress: string
}

const blankRent = (): RentRow => ({
  id: String(Date.now()), fromDate: '', toDate: '', declaredRent: 0, rentPerMonth: 0, periodRent: 0,
  remarks: '', mode: '', address: '', state: '', city: '', metro: '', landlordName: '', landlordPan: '', landlordAddress: '',
})

const DECLARATION_TEXT =
  'All the information provided are true and complete and I hereby solemnly declare to take responsibility of these details.'

const SECTIONS: { key: string; label: string; icon: AppIconName }[] = [
  { key: 'rent',      label: 'Rent Payment Details',        icon: 'home' },
  { key: '80c',       label: 'Chapter VIA — Section 80C',   icon: 'clipboard-list' },
  { key: 'other',     label: 'Chapter VIA — Other Sections', icon: 'file' },
  { key: 'income',    label: 'Income from Other Sources',   icon: 'wallet' },
  { key: 'self-prop', label: 'Self Occupied Property',      icon: 'house' },
  { key: 'let-prop',  label: 'Let Out Property',            icon: 'building' },
  { key: 'prev-emp',  label: 'Previous Employment Details', icon: 'briefcase' },
  { key: 'tax-calc',  label: 'Tax Calculator',              icon: 'scale' },
] as const

const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2 })

/* ═══════════════════════════════════════════
   Component
   ═══════════════════════════════════════════ */

export default function ActualProofForm() {
  const navigate = useNavigate()
  const [agreed, setAgreed] = useState(false)
  const [regime, setRegime] = useState<'old' | 'new'>('old')
  const [childrenSchool, setChildrenSchool] = useState('')
  const [childrenHostel, setChildrenHostel] = useState('')
  const [incomeBusiness, setIncomeBusiness] = useState('NO')
  const [openSections, setOpenSections] = useState<Set<string>>(new Set())

  const [rentRows, setRentRows] = useState<RentRow[]>([blankRent()])
  const [amounts80c, setAmounts80c] = useState<Record<number, string>>({})
  const [amountsOther, setAmountsOther] = useState<Record<number, string>>({})
  const [amountsIncome, setAmountsIncome] = useState<Record<number, string>>({})
  const [remarksIncome, setRemarksIncome] = useState<Record<number, string>>({})

  const toggle = (key: string) =>
    setOpenSections((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })

  const addRentRow = () => setRentRows((prev) => [...prev, blankRent()])
  const updateRent = (id: string, field: string, value: string | number) =>
    setRentRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
  const removeRentRow = (id: string) => {
    if (rentRows.length <= 1) return
    setRentRows((prev) => prev.filter((r) => r.id !== id))
  }

  const sumAmounts = (map: Record<number, string>) =>
    Object.values(map).reduce((s, v) => s + (parseFloat(v) || 0), 0)

  const handleSubmit = () => navigate('/payroll/actual-proof')

  const sectionSummary = (key: string): string => {
    switch (key) {
      case 'rent': return `${rentRows.length} entr${rentRows.length === 1 ? 'y' : 'ies'}`
      case '80c': { const n = Object.values(amounts80c).filter(v => parseFloat(v) > 0).length; return `${n} filled · ₹${fmt(sumAmounts(amounts80c))}` }
      case 'other': { const n = Object.values(amountsOther).filter(v => parseFloat(v) > 0).length; return `${n} filled · ₹${fmt(sumAmounts(amountsOther))}` }
      case 'income': { const n = Object.values(amountsIncome).filter(v => parseFloat(v) > 0).length; return `${n} filled · ₹${fmt(sumAmounts(amountsIncome))}` }
      default: return ''
    }
  }

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Actual Proof Submissions" />

      {/* ── Employee info strip ── */}
      <div className="di-strip">
        <div className="di-strip-item">
          <span className="di-strip-label">DOJ</span>
          <span className="di-strip-value">01/04/2025</span>
        </div>
        <div className="di-strip-item">
          <span className="di-strip-label">PAN</span>
          <span className="di-strip-value">xxxxxx236C</span>
        </div>
        <div className="di-strip-item">
          <span className="di-strip-label">DOB</span>
          <span className="di-strip-value">01/01/1994</span>
        </div>
        <div className="di-strip-item">
          <span className="di-strip-label">Type</span>
          <span className="di-strip-value">ACTUAL</span>
        </div>
        <div className="di-strip-item">
          <span className="di-strip-label">Children in School</span>
          <input type="number" className="di-strip-input" value={childrenSchool} onChange={(e) => setChildrenSchool(e.target.value)} />
        </div>
        <div className="di-strip-item">
          <span className="di-strip-label">Children in Hostel</span>
          <input type="number" className="di-strip-input" value={childrenHostel} onChange={(e) => setChildrenHostel(e.target.value)} />
        </div>
      </div>

      {/* ── Accordion sections ── */}
      <div className="di-accordion">
        {SECTIONS.map((sec) => {
          const isOpen = openSections.has(sec.key)
          return (
            <div key={sec.key} className={`di-panel${isOpen ? ' di-panel--open' : ''}`}>
              <button className="di-panel-header" onClick={() => toggle(sec.key)}>
                <span className="di-panel-icon"><AppIcon name={sec.icon} size={18} /></span>
                <span className="di-panel-title">{sec.label}</span>
                {!isOpen && sectionSummary(sec.key) && (
                  <span className="di-panel-summary">{sectionSummary(sec.key)}</span>
                )}
                <span className={`di-panel-chevron${isOpen ? ' open' : ''}`}>{'›'}</span>
              </button>

              {isOpen && (
                <div className="di-panel-body">
                  {sec.key === 'rent' && (
                    <RentSection rows={rentRows} onAdd={addRentRow} onUpdate={updateRent} onRemove={removeRentRow} />
                  )}
                  {sec.key === '80c' && (
                    <ProofDeductionList
                      items={SECTION_80C_PROOF}
                      amounts={amounts80c}
                      onChange={setAmounts80c}
                      showLimit
                      showDeclared
                    />
                  )}
                  {sec.key === 'other' && (
                    <ProofDeductionList
                      items={SECTION_OTHER_PROOF}
                      amounts={amountsOther}
                      onChange={setAmountsOther}
                      showLimit
                      showDeclared
                    />
                  )}
                  {sec.key === 'income' && (
                    <ProofDeductionList
                      items={INCOME_OTHER_PROOF.map(r => ({ ...r, maxLimit: '' }))}
                      amounts={amountsIncome}
                      onChange={setAmountsIncome}
                      showDeclared
                      showRemarks
                      remarks={remarksIncome}
                      onRemarksChange={setRemarksIncome}
                      showProof
                    />
                  )}
                  {sec.key === 'self-prop' && <SelfOccupiedProperty />}
                  {sec.key === 'let-prop' && <LetOutProperty />}
                  {sec.key === 'prev-emp' && <PreviousEmployment />}
                  {sec.key === 'tax-calc' && <TaxCalculator />}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* ── Income from Business ── */}
      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Income From Business and Profession Regime</span>
        </div>
        <div className="g-card-body">
          <div className="di-info-box">
            Your tax liability will decrease by INR 0 under the Old Regime. This is for reference only.
            The tax calculation is basic the monthly salary excluding any ad-hoc payment and any ad-hoc
            perquisite chargeable to tax. Please consult or check with your tax consultant for tax savings
            basis the tax regime opted.
          </div>
          <div className="di-regime-section">
            <div className="di-field-inline">
              <span className="field-label">Income from Business or Other Profession</span>
              <select className="form-control di-sm-select" value={incomeBusiness} onChange={(e) => setIncomeBusiness(e.target.value)}>
                <option value="NO">NO</option>
                <option value="YES">YES</option>
              </select>
            </div>
            <div className="di-regime-row">
              <label className={`di-regime-option${regime === 'old' ? ' active' : ''}`}>
                <input type="radio" name="regime" value="old" checked={regime === 'old'} onChange={() => setRegime('old')} />
                <span>Old Regime</span>
              </label>
              <label className={`di-regime-option${regime === 'new' ? ' active' : ''}`}>
                <input type="radio" name="regime" value="new" checked={regime === 'new'} onChange={() => setRegime('new')} />
                <span>New Regime</span>
              </label>
            </div>
            <div className="di-field-inline">
              <span className="field-label">Opted Regime</span>
              <div className="readonly-field di-sm-field">{regime === 'old' ? 'Old Regime' : 'New Regime'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Declaration ── */}
      <div className="g-card">
        <div className="g-card-head"><span className="g-card-label">Declaration</span></div>
        <DeclarationBlock text={DECLARATION_TEXT} agreed={agreed} onAgreeChange={setAgreed} onSubmit={handleSubmit} />
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Sub-components
   ═══════════════════════════════════════════ */

function RentSection({ rows, onAdd, onUpdate, onRemove }: {
  rows: RentRow[]
  onAdd: () => void
  onUpdate: (id: string, field: string, value: string | number) => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="di-rent">
      {rows.map((r, i) => (
        <div key={r.id} className="di-rent-card">
          <div className="di-rent-card-head">
            <span className="di-rent-num">Entry {i + 1}</span>
            {rows.length > 1 && (
              <button className="di-remove-btn" onClick={() => onRemove(r.id)}>Remove</button>
            )}
          </div>
          <div className="di-rent-grid">
            <Field label="From Date" required>
              <input type="date" className="form-control form-date" value={r.fromDate} onChange={(e) => onUpdate(r.id, 'fromDate', e.target.value)} />
            </Field>
            <Field label="To Date" required>
              <input type="date" className="form-control form-date" value={r.toDate} onChange={(e) => onUpdate(r.id, 'toDate', e.target.value)} />
            </Field>
            <Field label="Declared Rent Per Month">
              <div className="readonly-field">0</div>
            </Field>
            <Field label="Rent Per Month" required>
              <input type="number" className="form-control" value={r.rentPerMonth || ''} placeholder="0" onChange={(e) => onUpdate(r.id, 'rentPerMonth', parseFloat(e.target.value) || 0)} />
            </Field>
            <Field label="Period Rent">
              <input type="number" className="form-control" value={r.periodRent || ''} placeholder="0" onChange={(e) => onUpdate(r.id, 'periodRent', parseFloat(e.target.value) || 0)} />
            </Field>
            <Field label="Proof Attachment">
              <FileDropZone compact />
            </Field>
            <Field label="Remarks">
              <input type="text" className="form-control" value={r.remarks} onChange={(e) => onUpdate(r.id, 'remarks', e.target.value)} />
            </Field>
            <Field label="Mode of Payment">
              <select className="form-control" value={r.mode} onChange={(e) => onUpdate(r.id, 'mode', e.target.value)}>
                <option value="">-- Select --</option>
                {PAYMENT_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Property Address">
              <input type="text" className="form-control" value={r.address} onChange={(e) => onUpdate(r.id, 'address', e.target.value)} />
            </Field>
            <Field label="State">
              <select className="form-control" value={r.state} onChange={(e) => onUpdate(r.id, 'state', e.target.value)}>
                <option value="">Select</option>
                {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="City">
              <select className="form-control" value={r.city} onChange={(e) => onUpdate(r.id, 'city', e.target.value)}>
                <option value="">Select</option>
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Metro Yes/No">
              <input type="text" className="form-control" value={r.metro} readOnly placeholder={'—'} />
            </Field>
            <Field label="Landlord Name">
              <input type="text" className="form-control" value={r.landlordName} onChange={(e) => onUpdate(r.id, 'landlordName', e.target.value)} />
            </Field>
            <Field label="Landlord PAN">
              <input type="text" className="form-control" value={r.landlordPan} onChange={(e) => onUpdate(r.id, 'landlordPan', e.target.value)} />
            </Field>
            <Field label="Landlord Address">
              <input type="text" className="form-control" value={r.landlordAddress} onChange={(e) => onUpdate(r.id, 'landlordAddress', e.target.value)} />
            </Field>
          </div>
        </div>
      ))}
      <button className="pill-btn pill-btn-mint" onClick={onAdd}>+ Add Entry</button>
    </div>
  )
}

function ProofDeductionList({ items, amounts, onChange, showLimit, showDeclared, showRemarks, remarks, onRemarksChange, showProof }: {
  items: { particular: string; maxLimit?: string }[]
  amounts: Record<number, string>
  onChange: React.Dispatch<React.SetStateAction<Record<number, string>>>
  showLimit?: boolean
  showDeclared?: boolean
  showRemarks?: boolean
  remarks?: Record<number, string>
  onRemarksChange?: React.Dispatch<React.SetStateAction<Record<number, string>>>
  showProof?: boolean
}) {
  const updateAmount = (i: number, val: string) => onChange((prev) => ({ ...prev, [i]: val }))
  const updateRemark = (i: number, val: string) => onRemarksChange?.((prev) => ({ ...prev, [i]: val }))

  return (
    <div className="di-deductions">
      <div className="di-ded-header">
        <span className="di-ded-h-name">Particulars</span>
        {showLimit && <span className="di-ded-h-limit">Max Limit</span>}
        {showDeclared && <span className="di-ded-h-amount" style={{ width: 100 }}>Declared Amt</span>}
        <span className="di-ded-h-amount">Actual Amount</span>
        {showRemarks && <span className="di-ded-h-amount" style={{ width: 140 }}>Remarks</span>}
        {showProof && <span className="di-ded-h-amount" style={{ width: 160 }}>Proof</span>}
      </div>
      {items.map((item, i) => (
        <div key={i} className={`di-ded-row${(amounts[i] && parseFloat(amounts[i]) > 0) ? ' di-ded-row--filled' : ''}`}>
          <span className="di-ded-name">{item.particular}</span>
          {showLimit && <span className="di-ded-limit">{item.maxLimit}</span>}
          {showDeclared && (
            <span className="di-ded-limit" style={{ width: 100, color: 'var(--muted)' }}>0.00</span>
          )}
          <input
            type="number"
            className="form-control di-ded-input"
            value={amounts[i] ?? ''}
            placeholder="0.00"
            onChange={(e) => updateAmount(i, e.target.value)}
          />
          {showRemarks && (
            <input
              type="text"
              className="form-control di-ded-input"
              style={{ textAlign: 'left' }}
              value={remarks?.[i] ?? ''}
              placeholder=""
              onChange={(e) => updateRemark(i, e.target.value)}
            />
          )}
          {showProof && (
            <div style={{ width: 160, flexShrink: 0 }}>
              <FileDropZone compact />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function SelfOccupiedProperty() {
  return (
    <div className="di-prop-form">
      <div className="di-prop-grid">
        <Field label="First Residential Property"><input type="checkbox" className="declaration-checkbox" /></Field>
        <Field label="Limit"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Declared Interest Amount"><div className="readonly-field">0</div></Field>
        <Field label="Actual Interest Amount"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Remarks"><input type="text" className="form-control" /></Field>
        <Field label="Address of Property" required><input type="text" className="form-control" /></Field>
        <Field label="Date of Occupation" required><input type="date" className="form-control form-date" /></Field>
        <Field label="City" required>
          <select className="form-control"><option value="">Select</option>{CITIES.map(c => <option key={c} value={c}>{c}</option>)}</select>
        </Field>
        <Field label="Loan Sanction Date" required><input type="date" className="form-control form-date" /></Field>
        <Field label="Loan Sanction Amount" required><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Actual Value of House Property" required><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Lender Name" required><input type="text" className="form-control" /></Field>
        <Field label="Lender Address" required><input type="text" className="form-control" /></Field>
        <Field label="Lender PAN" required><input type="text" className="form-control" /></Field>
        <Field label="Proof Attachment"><FileDropZone compact /></Field>
      </div>
    </div>
  )
}

function LetOutProperty() {
  return (
    <div className="di-prop-form">
      <div className="di-prop-grid">
        <Field label="Address of the Property" required><input type="text" className="form-control" /></Field>
        <Field label="Date of Occupation" required><input type="date" className="form-control form-date" /></Field>
        <Field label="Declared Rental Income"><div className="readonly-field">0</div></Field>
        <Field label="Actual Rental Income Received"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Remarks"><input type="text" className="form-control" /></Field>
        <Field label="Municipal Tax Paid" required><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Net Annual Value"><div className="readonly-field">0</div></Field>
        <Field label="Repair (30% of Net Annual Value)"><div className="readonly-field">0</div></Field>
        <Field label="Net Rental Income"><div className="readonly-field">0</div></Field>
        <Field label="Interest on Borrowed Capital"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Lender Name"><input type="text" className="form-control" /></Field>
        <Field label="Loss Amount from Previous Year"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Taxable Income"><div className="readonly-field">0</div></Field>
        <Field label="Address of the Lender" required><input type="text" className="form-control" /></Field>
        <Field label="PAN of the Lender"><input type="text" className="form-control" /></Field>
        <Field label="Proof Attachment"><FileDropZone compact /></Field>
      </div>
    </div>
  )
}

function PreviousEmployment() {
  return (
    <div className="di-prop-form">
      <div className="di-prop-grid">
        <Field label="Company Name" required><input type="text" className="form-control" /></Field>
        <Field label="Company PAN"><input type="text" className="form-control" /></Field>
        <Field label="Company TAN"><input type="text" className="form-control" /></Field>
        <Field label="From Date"><input type="date" className="form-control form-date" /></Field>
        <Field label="To Date"><input type="date" className="form-control form-date" /></Field>
        <Field label="Earning After Exemption 10"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Provident Fund"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Professional Tax"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Voluntary Provident Fund"><input type="number" className="form-control" defaultValue={0} /></Field>
        <Field label="Remarks"><input type="text" className="form-control" /></Field>
        <Field label="Proof Attachment"><FileDropZone compact /></Field>
        <Field label="Actual Income Tax"><input type="number" className="form-control" defaultValue={0} /></Field>
      </div>
    </div>
  )
}

function TaxCalculator() {
  return (
    <div className="di-tax-calc">
      <div className="di-tax-header">
        <span className="di-tax-h-name">Particulars</span>
        <span className="di-tax-h-col">New Regime</span>
        <span className="di-tax-h-col">Old Regime</span>
      </div>
      {TAX_CALCULATOR.map((row, i) => {
        const isTotal = row.particular === 'Total Tax Payable'
        return (
          <div key={i} className={`di-tax-row${isTotal ? ' di-tax-row--total' : ''}`}>
            <span className="di-tax-name">{row.particular}</span>
            <span className={`di-tax-val${isTotal ? ' di-tax-val--highlight' : ''}`}>{fmt(row.newRegime)}</span>
            <span className={`di-tax-val${isTotal ? ' di-tax-val--highlight' : ''}`}>{fmt(row.oldRegime)}</span>
          </div>
        )
      })}
    </div>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="di-field">
      <span className={`field-label${required ? ' di-req' : ''}`}>{label}</span>
      {children}
    </div>
  )
}
