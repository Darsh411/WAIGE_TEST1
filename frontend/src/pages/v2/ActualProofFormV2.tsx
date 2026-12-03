import { useState } from 'react'
import { UPLOAD_ACCEPT, validateUpload } from '../../utils/uploads'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../../components/PageHeader'
import AppIcon, { type AppIconName } from '../../components/AppIcon'
import DeclarationBlock from '../../components/DeclarationBlock'
import '../../styles/v2-shared.css'
import { PopoverDateField } from '../../components/form'
import './DeclareInvestmentsV2.css'

/* ═══════════════════════════════════════════
   Static data (same items as DeclareInvestmentsV2)
   ═══════════════════════════════════════════ */

const SECTION_80C = [
  { particular: 'Life Insurance Premium', maxLimit: '1,50,000' },
  { particular: 'Provident Fund', maxLimit: '1,50,000' },
  { particular: 'Public Provident Fund (PPF)', maxLimit: '1,50,000' },
  { particular: 'National Savings Certificate (NSC)', maxLimit: '1,50,000' },
  { particular: 'Equity Linked Savings Scheme', maxLimit: '1,50,000' },
  { particular: 'Contribution to Pension Fund', maxLimit: '1,50,000' },
  { particular: 'Housing Loan - Principal Re-payment', maxLimit: '1,50,000' },
  { particular: 'ULIP', maxLimit: '1,50,000' },
  { particular: 'Deposit in Sukanya Samriddhi', maxLimit: '1,50,000' },
  { particular: 'Term Deposit with a Bank (5 years)', maxLimit: '1,50,000' },
  { particular: 'Stamp Duty & Registration for House Property', maxLimit: '1,50,000' },
  { particular: 'Tuition Fees', maxLimit: '1,50,000' },
  { particular: 'Mutual Fund (ELSS)', maxLimit: '1,50,000' },
  { particular: 'Infrastructure Bonds', maxLimit: '1,50,000' },
  { particular: 'Subscription to notified bonds of NABARD', maxLimit: '1,50,000' },
]

const SECTION_OTHER = [
  { particular: '80CCC - Contribution to Pension Fund', maxLimit: 'No Limit' },
  { particular: '80CCD - NPS Employee Contribution', maxLimit: '50,000' },
  { particular: '80D - Medical Insurance (Self/Family)', maxLimit: '50,000' },
  { particular: '80DD - Disabled Dependent (>=40% & <80%)', maxLimit: '75,000' },
  { particular: '80DD - Disabled Dependent (>=80%)', maxLimit: '1,25,000' },
  { particular: '80DDB - Medical Treatment for Specific Disease', maxLimit: '40,000' },
  { particular: '80DDB - Senior Citizen', maxLimit: '1,00,000' },
  { particular: '80E - Interest on Education Loan', maxLimit: 'No Limit' },
  { particular: '80EE - Interest on Housing Loan', maxLimit: '50,000' },
  { particular: '80EEB - Interest on Electric Vehicle Loan', maxLimit: '1,50,000' },
  { particular: '80G - Donations to approved fund (50%)', maxLimit: 'No Limit' },
  { particular: '80G - Donations to approved fund (100%)', maxLimit: 'No Limit' },
  { particular: '80GG - Rent paid (No HRA)', maxLimit: '60,000' },
  { particular: '80TTA - Interest on Savings Account', maxLimit: '10,000' },
  { particular: '80U - Permanent Physical Disability (>=40%)', maxLimit: '75,000' },
  { particular: '80U - Permanent Physical Disability (>=80%)', maxLimit: '1,25,000' },
]

const INCOME_SOURCES = [
  { particular: 'Income from Let Out Property', maxLimit: undefined },
  { particular: 'Interest from Income Tax Refund', maxLimit: undefined },
  { particular: 'Any Other Income', maxLimit: undefined },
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

type CategoryKey =
  | 'rent'
  | '80c'
  | 'other'
  | 'income'
  | 'selfProp'
  | 'letProp'
  | 'prevEmp'
  | 'taxCalc'

interface BentoCategory {
  key: CategoryKey
  icon: AppIconName
  title: string
  description: string
}

const CATEGORIES: BentoCategory[] = [
  { key: 'rent',     icon: 'home',           title: 'Rent Payment',        description: 'HRA rent receipts' },
  { key: '80c',      icon: 'clipboard-list', title: 'Section 80C',         description: '15 deduction items' },
  { key: 'other',    icon: 'file',           title: 'Other Sections',      description: '16 deduction items' },
  { key: 'income',   icon: 'wallet',         title: 'Income Sources',      description: '3 income items' },
  { key: 'selfProp', icon: 'house',          title: 'Self Property',       description: 'Self occupied property' },
  { key: 'letProp',  icon: 'building',       title: 'Let Property',        description: 'Let out property' },
  { key: 'prevEmp',  icon: 'briefcase',      title: 'Previous Employment', description: 'Prior employer details' },
  { key: 'taxCalc',  icon: 'scale',          title: 'Tax Calculator',      description: 'Compare regime taxes' },
]

interface RentRow {
  id: string
  fromDate: string
  toDate: string
  isMetro: string
  declaredAmount: number
  actualAmount: number
  remarks: string
  landlordPan: string
  landlordName: string
  proofFile: string
}

const blankRent = (): RentRow => ({
  id: String(Date.now()) + Math.random().toString(36).slice(2, 6),
  fromDate: '',
  toDate: '',
  isMetro: '',
  declaredAmount: 0,
  actualAmount: 0,
  remarks: '',
  landlordPan: '',
  landlordName: '',
  proofFile: '',
})

interface SelfPropertyForm {
  lenderName: string
  lenderPan: string
  declaredInterest: number
  actualInterest: number
  remarks: string
  proofFile: string
}

interface LetPropertyForm {
  grossRentAnnual: number
  declaredMunicipalTax: number
  actualMunicipalTax: number
  unrealizedRent: number
  declaredInterest: number
  actualInterest: number
  remarks: string
  proofFile: string
}

interface PrevEmploymentForm {
  employerName: string
  declaredIncome: number
  actualIncome: number
  declaredTds: number
  actualTds: number
  providentFund: number
  remarks: string
  proofFile: string
}

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const DECLARATION_TEXT =
  'All the information provided are true and complete and I hereby solemnly declare to take responsibility of these details.'

/* ═══════════════════════════════════════════
   Component
   ═══════════════════════════════════════════ */

export default function ActualProofFormV2() {
  const navigate = useNavigate()
  const [openModal, setOpenModal] = useState<CategoryKey | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [regime, setRegime] = useState<'old' | 'new'>('new')

  /* Rent */
  const [rentRows, setRentRows] = useState<RentRow[]>([blankRent()])
  const addRentRow = () => setRentRows((prev) => [...prev, blankRent()])
  const updateRent = (id: string, field: keyof RentRow, value: string | number) =>
    setRentRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
  const removeRentRow = (id: string) => {
    if (rentRows.length <= 1) return
    setRentRows((prev) => prev.filter((r) => r.id !== id))
  }

  /* Section 80C */
  const [amounts80c, setAmounts80c] = useState<Record<number, string>>({})
  const [remarks80c, setRemarks80c] = useState<Record<number, string>>({})
  const [proofs80c, setProofs80c] = useState<Record<number, string>>({})
  const update80c = (i: number, val: string) =>
    setAmounts80c((prev) => ({ ...prev, [i]: val }))
  const updateRemark80c = (i: number, val: string) =>
    setRemarks80c((prev) => ({ ...prev, [i]: val }))
  const updateProof80c = (i: number, val: string) =>
    setProofs80c((prev) => ({ ...prev, [i]: val }))

  /* Other Sections */
  const [amountsOther, setAmountsOther] = useState<Record<number, string>>({})
  const [remarksOther, setRemarksOther] = useState<Record<number, string>>({})
  const [proofsOther, setProofsOther] = useState<Record<number, string>>({})
  const updateOther = (i: number, val: string) =>
    setAmountsOther((prev) => ({ ...prev, [i]: val }))
  const updateRemarkOther = (i: number, val: string) =>
    setRemarksOther((prev) => ({ ...prev, [i]: val }))
  const updateProofOther = (i: number, val: string) =>
    setProofsOther((prev) => ({ ...prev, [i]: val }))

  /* Income Sources */
  const [amountsIncome, setAmountsIncome] = useState<Record<number, string>>({})
  const [remarksIncome, setRemarksIncome] = useState<Record<number, string>>({})
  const [proofsIncome, setProofsIncome] = useState<Record<number, string>>({})
  const updateIncome = (i: number, val: string) =>
    setAmountsIncome((prev) => ({ ...prev, [i]: val }))
  const updateRemarkIncome = (i: number, val: string) =>
    setRemarksIncome((prev) => ({ ...prev, [i]: val }))
  const updateProofIncome = (i: number, val: string) =>
    setProofsIncome((prev) => ({ ...prev, [i]: val }))

  /* Self Property */
  const [selfProp, setSelfProp] = useState<SelfPropertyForm>({
    lenderName: '',
    lenderPan: '',
    declaredInterest: 0,
    actualInterest: 0,
    remarks: '',
    proofFile: '',
  })

  /* Let Property */
  const [letProp, setLetProp] = useState<LetPropertyForm>({
    grossRentAnnual: 0,
    declaredMunicipalTax: 0,
    actualMunicipalTax: 0,
    unrealizedRent: 0,
    declaredInterest: 0,
    actualInterest: 0,
    remarks: '',
    proofFile: '',
  })

  /* Previous Employment */
  const [prevEmp, setPrevEmp] = useState<PrevEmploymentForm>({
    employerName: '',
    declaredIncome: 0,
    actualIncome: 0,
    declaredTds: 0,
    actualTds: 0,
    providentFund: 0,
    remarks: '',
    proofFile: '',
  })

  /* Totals */
  const sumAmounts = (map: Record<number, string>) =>
    Object.values(map).reduce((s, v) => s + (parseFloat(v) || 0), 0)

  const totalActual =
    sumAmounts(amounts80c) +
    sumAmounts(amountsOther) +
    sumAmounts(amountsIncome) +
    selfProp.actualInterest +
    letProp.actualInterest +
    prevEmp.actualIncome +
    rentRows.reduce((s, r) => s + r.actualAmount, 0)

  const countFilled = (map: Record<number, string>) =>
    Object.values(map).filter((v) => parseFloat(v) > 0).length

  const sectionsFilled = [
    rentRows.some((r) => r.actualAmount > 0),
    countFilled(amounts80c) > 0,
    countFilled(amountsOther) > 0,
    countFilled(amountsIncome) > 0,
    selfProp.actualInterest > 0,
    letProp.actualMunicipalTax > 0 || letProp.actualInterest > 0,
    prevEmp.actualIncome > 0,
    false,
  ].filter(Boolean).length

  const sectionAmount = (key: CategoryKey): number => {
    switch (key) {
      case 'rent': return rentRows.reduce((s, r) => s + r.actualAmount, 0)
      case '80c': return sumAmounts(amounts80c)
      case 'other': return sumAmounts(amountsOther)
      case 'income': return sumAmounts(amountsIncome)
      case 'selfProp': return selfProp.actualInterest
      case 'letProp': return letProp.actualInterest
      case 'prevEmp': return prevEmp.actualIncome
      case 'taxCalc': return 0
    }
  }

  const sectionItemCount = (key: CategoryKey): string => {
    switch (key) {
      case 'rent': return `${rentRows.length} entr${rentRows.length === 1 ? 'y' : 'ies'}`
      case '80c': return `${countFilled(amounts80c)} of ${SECTION_80C.length} filled`
      case 'other': return `${countFilled(amountsOther)} of ${SECTION_OTHER.length} filled`
      case 'income': return `${countFilled(amountsIncome)} of ${INCOME_SOURCES.length} filled`
      case 'selfProp': return selfProp.actualInterest > 0 ? '1 item filled' : 'Not filled'
      case 'letProp': return letProp.actualInterest > 0 ? '1 item filled' : 'Not filled'
      case 'prevEmp': return prevEmp.employerName ? '1 item filled' : 'Not filled'
      case 'taxCalc': return `${TAX_CALCULATOR.length} line items`
    }
  }

  const sectionProgress = (key: CategoryKey): number => {
    switch (key) {
      case 'rent': return rentRows.some((r) => r.actualAmount > 0) ? 100 : 0
      case '80c': return (countFilled(amounts80c) / SECTION_80C.length) * 100
      case 'other': return (countFilled(amountsOther) / SECTION_OTHER.length) * 100
      case 'income': return (countFilled(amountsIncome) / INCOME_SOURCES.length) * 100
      case 'selfProp': return selfProp.actualInterest > 0 ? 100 : 0
      case 'letProp': return (letProp.actualMunicipalTax > 0 || letProp.actualInterest > 0) ? 100 : 0
      case 'prevEmp': return prevEmp.employerName ? 100 : 0
      case 'taxCalc': return 100
    }
  }

  const handleSubmit = () => navigate('/payroll/actual-proof')

  const closeModal = () => setOpenModal(null)

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Actual Proof Submissions" />

      {/* ── Employee info strip ── */}
      <div className="v2-info-strip">
        <div className="v2-info-cell">
          <span className="v2-info-label">DOJ</span>
          <span className="v2-info-value">01/04/2025</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">PAN</span>
          <span className="v2-info-value">xxxxxx236C</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">DOB</span>
          <span className="v2-info-value">01/01/1994</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">Type</span>
          <span className="v2-info-value">ACTUAL</span>
        </div>
      </div>

      {/* ── Hero stats row ── */}
      <div className="v2-hero">
        <div className="v2-hero-card">
          <div className="v2-hero-val v2-hero-val--violet">{fmt(totalActual)}</div>
          <div className="v2-hero-label">Total Actual</div>
        </div>
        <div className="v2-hero-card v2-hero-card--mint">
          <div className="v2-hero-val">{sectionsFilled} of 8</div>
          <div className="v2-hero-label">Sections Filled</div>
        </div>
        <div className="v2-hero-card v2-hero-card--amber">
          <div className="v2-hero-val">{regime === 'old' ? 'Old' : 'New'}</div>
          <div className="v2-hero-label">Regime</div>
          <div className="div2-hero-regime">
            <button
              className={`div2-hero-regime-btn${regime === 'old' ? ' div2-hero-regime-btn--active' : ''}`}
              onClick={() => setRegime('old')}
            >
              Old
            </button>
            <button
              className={`div2-hero-regime-btn${regime === 'new' ? ' div2-hero-regime-btn--active' : ''}`}
              onClick={() => setRegime('new')}
            >
              New
            </button>
          </div>
        </div>
      </div>

      {/* ── Bento grid ── */}
      <div className="v2-bento">
        {CATEGORIES.map((cat) => (
          <div
            key={cat.key}
            className="v2-bento-card"
            onClick={() => setOpenModal(cat.key)}
          >
            <div className="v2-bento-top">
              <div className="v2-bento-icon"><AppIcon name={cat.icon} size={22} /></div>
              <span className="v2-bento-arrow">{'→'}</span>
            </div>
            <div className="v2-bento-title">{cat.title}</div>
            <div className="v2-bento-meta">{sectionItemCount(cat.key)}</div>
            <div className="v2-progress">
              <div
                className="v2-progress-fill v2-progress-fill--mint"
                style={{ width: `${sectionProgress(cat.key)}%` }}
              />
            </div>
            <div className="v2-bento-footer">
              <span className="v2-bento-amount">{fmt(sectionAmount(cat.key))}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Modal overlays ── */}
      {openModal === 'rent' && (
        <ProofModalShell title="Rent Payment" subtitle="HRA rent receipts with proof" onClose={closeModal} wide>
          <ProofRentModalContent
            rows={rentRows}
            onAdd={addRentRow}
            onUpdate={updateRent}
            onRemove={removeRentRow}
          />
        </ProofModalShell>
      )}

      {openModal === '80c' && (
        <ProofModalShell title="Section 80C" subtitle="Declared vs Actual with proof uploads" onClose={closeModal} wide>
          <ProofDeductionModalContent
            items={SECTION_80C}
            amounts={amounts80c}
            remarks={remarks80c}
            proofs={proofs80c}
            onUpdateAmount={update80c}
            onUpdateRemark={updateRemark80c}
            onUpdateProof={updateProof80c}
          />
        </ProofModalShell>
      )}

      {openModal === 'other' && (
        <ProofModalShell title="Other Sections" subtitle="Declared vs Actual with proof uploads" onClose={closeModal} wide>
          <ProofDeductionModalContent
            items={SECTION_OTHER}
            amounts={amountsOther}
            remarks={remarksOther}
            proofs={proofsOther}
            onUpdateAmount={updateOther}
            onUpdateRemark={updateRemarkOther}
            onUpdateProof={updateProofOther}
          />
        </ProofModalShell>
      )}

      {openModal === 'income' && (
        <ProofModalShell title="Income Sources" subtitle="Declared vs Actual with proof uploads" onClose={closeModal} wide>
          <ProofDeductionModalContent
            items={INCOME_SOURCES}
            amounts={amountsIncome}
            remarks={remarksIncome}
            proofs={proofsIncome}
            onUpdateAmount={updateIncome}
            onUpdateRemark={updateRemarkIncome}
            onUpdateProof={updateProofIncome}
          />
        </ProofModalShell>
      )}

      {openModal === 'selfProp' && (
        <ProofModalShell title="Self Occupied Property" subtitle="Declared vs Actual comparison" onClose={closeModal}>
          <ProofSelfPropertyModalContent form={selfProp} onChange={setSelfProp} />
        </ProofModalShell>
      )}

      {openModal === 'letProp' && (
        <ProofModalShell title="Let Out Property" subtitle="Declared vs Actual comparison" onClose={closeModal}>
          <ProofLetPropertyModalContent form={letProp} onChange={setLetProp} />
        </ProofModalShell>
      )}

      {openModal === 'prevEmp' && (
        <ProofModalShell title="Previous Employment" subtitle="Declared vs Actual comparison" onClose={closeModal}>
          <ProofPrevEmploymentModalContent form={prevEmp} onChange={setPrevEmp} />
        </ProofModalShell>
      )}

      {openModal === 'taxCalc' && (
        <ProofModalShell title="Tax Calculator" subtitle="Comparison across regimes" onClose={closeModal} wide>
          <ProofTaxCalcModalContent />
        </ProofModalShell>
      )}

      {/* ── Declaration ── */}
      <div className="v2-section div2-declaration">
        <div className="v2-section-head">
          <span className="g-card-label">Declaration</span>
        </div>
        <DeclarationBlock
          text={DECLARATION_TEXT}
          agreed={agreed}
          onAgreeChange={setAgreed}
          onSubmit={handleSubmit}
        />
      </div>

      {/* No floating footer — same as Declare Investments. Regime is on the
          hero card, Total Actual is the first hero stat, and DeclarationBlock
          renders the Submit. */}
    </div>
  )
}

/* ═══════════════════════════════════════════
   Modal Shell
   ═══════════════════════════════════════════ */

function ProofModalShell({
  title,
  subtitle,
  onClose,
  wide,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  wide?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="v2-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`v2-modal${wide ? ' v2-modal--wide' : ''}`}>
        <div className="v2-modal-head">
          <div>
            <div className="v2-modal-title">{title}</div>
            {subtitle && <div className="v2-modal-subtitle">{subtitle}</div>}
          </div>
          <button className="v2-modal-close" onClick={onClose}>{'×'}</button>
        </div>
        <div className="v2-modal-body">
          {children}
        </div>
        <div className="v2-modal-footer">
          <button className="cta-btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Proof Rent Payment Modal Content
   ═══════════════════════════════════════════ */

function ProofRentModalContent({
  rows,
  onAdd,
  onUpdate,
  onRemove,
}: {
  rows: RentRow[]
  onAdd: () => void
  onUpdate: (id: string, field: keyof RentRow, value: string | number) => void
  onRemove: (id: string) => void
}) {
  const handleFileChange = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // accept only filters the picker; refuse anything else outright.
    if (file && validateUpload(file)) {
      e.target.value = ''
      return
    }
    if (file) onUpdate(id, 'proofFile', file.name)
  }

  return (
    <div className="v2-card-list">
      {rows.map((r) => (
        <div key={r.id} className="div2-rent-card">
          <div className="div2-rent-grid">
            <div>
              <label className="field-label">From</label>
              <PopoverDateField
                value={r.fromDate}
                onChange={(value) => onUpdate(r.id, 'fromDate', value)}
              />
            </div>
            <div>
              <label className="field-label">To</label>
              <PopoverDateField
                value={r.toDate}
                onChange={(value) => onUpdate(r.id, 'toDate', value)}
              />
            </div>
            <div>
              <label className="field-label">Metro?</label>
              <select
                className="div2-input"
                value={r.isMetro}
                onChange={(e) => onUpdate(r.id, 'isMetro', e.target.value)}
              >
                <option value="">--</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
            <div>
              <label className="field-label">Declared Amount</label>
              <div className="readonly-field div2-amount">{fmt(r.declaredAmount)}</div>
            </div>
            <div>
              <label className="field-label">Actual Amount</label>
              <input
                type="number"
                className="div2-input div2-input--amount"
                value={r.actualAmount || ''}
                placeholder="0.00"
                onChange={(e) =>
                  onUpdate(r.id, 'actualAmount', parseFloat(e.target.value) || 0)
                }
              />
            </div>
            <div>
              <label className="field-label">Landlord PAN</label>
              <input
                type="text"
                className="div2-input"
                value={r.landlordPan}
                placeholder="PAN"
                onChange={(e) => onUpdate(r.id, 'landlordPan', e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Remarks</label>
              <input
                type="text"
                className="div2-input"
                value={r.remarks}
                placeholder=""
                onChange={(e) => onUpdate(r.id, 'remarks', e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Proof</label>
              <label className="div2-upload-btn">
                Upload
                <input
                  type="file"
                  accept={UPLOAD_ACCEPT}
                  style={{ display: 'none' }}
                  onChange={(e) => handleFileChange(r.id, e)}
                />
              </label>
              {r.proofFile && <div className="div2-file-name">{r.proofFile}</div>}
            </div>
          </div>
          {rows.length > 1 && (
            <div className="div2-rent-actions">
              <button className="div2-remove-btn" onClick={() => onRemove(r.id)}>
                Remove
              </button>
            </div>
          )}
        </div>
      ))}
      <div className="div2-add-row">
        <button className="pill-btn" onClick={onAdd}>
          + Add Entry
        </button>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Proof Deduction Modal Content (80C / Other / Income)
   ═══════════════════════════════════════════ */

function ProofDeductionModalContent({
  items,
  amounts,
  remarks,
  proofs,
  onUpdateAmount,
  onUpdateRemark,
  onUpdateProof,
}: {
  items: { particular: string; maxLimit?: string }[]
  amounts: Record<number, string>
  remarks: Record<number, string>
  proofs: Record<number, string>
  onUpdateAmount: (i: number, val: string) => void
  onUpdateRemark: (i: number, val: string) => void
  onUpdateProof: (i: number, val: string) => void
}) {
  const handleFile = (i: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // accept only filters the picker; refuse anything else outright.
    if (file && validateUpload(file)) {
      e.target.value = ''
      return
    }
    if (file) onUpdateProof(i, file.name)
  }

  return (
    <div className="v2-card-list">
      {items.map((item, i) => {
        const filled = amounts[i] && parseFloat(amounts[i]) > 0
        return (
          <div
            key={i}
            className={`div2-deduction-item${filled ? ' div2-deduction-item--filled' : ''}`}
            style={{ flexWrap: 'wrap', gap: '12px' }}
          >
            <div className="div2-deduction-body">
              <div className="div2-deduction-name">{item.particular}</div>
              {item.maxLimit && (
                <span className="v2-card-tag v2-card-tag--amber" style={{ marginTop: '4px', display: 'inline-block' }}>
                  Limit: {item.maxLimit}
                </span>
              )}
            </div>
            <div className="div2-proof-amounts">
              <div className="div2-proof-field">
                <span className="field-label">Declared</span>
                <div className="readonly-field div2-amount">0.00</div>
              </div>
              <div className="div2-proof-field">
                <span className="field-label">Actual</span>
                <input
                  type="number"
                  className="div2-input div2-input--amount"
                  value={amounts[i] ?? ''}
                  placeholder="0.00"
                  onChange={(e) => onUpdateAmount(i, e.target.value)}
                />
              </div>
            </div>
            {/* Remarks and proof sit in labelled columns like the amounts, so
                every control in the row shares one label line and one box. */}
            <div className="div2-proof-amounts">
              <div className="div2-proof-field">
                <span className="field-label">Remarks</span>
                <input
                  type="text"
                  className="div2-input div2-input--remarks"
                  value={remarks[i] ?? ''}
                  placeholder="Remarks"
                  onChange={(e) => onUpdateRemark(i, e.target.value)}
                />
              </div>
              <div className="div2-proof-field">
                <span className="field-label">Proof</span>
                <label className="div2-upload-btn">
                  Upload
                  <input
                    type="file"
                    accept={UPLOAD_ACCEPT}
                    style={{ display: 'none' }}
                    onChange={(e) => handleFile(i, e)}
                  />
                </label>
              </div>
            </div>
            {proofs[i] && <div className="div2-file-name">{proofs[i]}</div>}
          </div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════════════════════════
   Proof Self Occupied Property Modal Content
   ═══════════════════════════════════════════ */

function ProofSelfPropertyModalContent({
  form,
  onChange,
}: {
  form: SelfPropertyForm
  onChange: React.Dispatch<React.SetStateAction<SelfPropertyForm>>
}) {
  const set = <K extends keyof SelfPropertyForm>(
    field: K,
    value: SelfPropertyForm[K]
  ) => onChange((prev) => ({ ...prev, [field]: value }))

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // accept only filters the picker; refuse anything else outright.
    if (file && validateUpload(file)) {
      e.target.value = ''
      return
    }
    if (file) set('proofFile', file.name)
  }

  return (
    <div className="div2-form-section">
      <div className="v2-form-grid">
        <div>
          <label className="field-label">Lender Name</label>
          <input
            type="text"
            className="form-control"
            value={form.lenderName}
            onChange={(e) => set('lenderName', e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Lender PAN</label>
          <input
            type="text"
            className="form-control"
            value={form.lenderPan}
            onChange={(e) => set('lenderPan', e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Declared Interest Amount</label>
          <div className="readonly-field div2-amount">{fmt(form.declaredInterest)}</div>
        </div>
        <div>
          <label className="field-label">Actual Interest Amount</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.actualInterest || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('actualInterest', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Remarks</label>
          <input
            type="text"
            className="form-control"
            value={form.remarks}
            onChange={(e) => set('remarks', e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Proof</label>
          <label className="div2-upload-btn">
            Upload
            <input type="file" accept={UPLOAD_ACCEPT} style={{ display: 'none' }} onChange={handleFile} />
          </label>
          {form.proofFile && <div className="div2-file-name">{form.proofFile}</div>}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Proof Let Out Property Modal Content
   ═══════════════════════════════════════════ */

function ProofLetPropertyModalContent({
  form,
  onChange,
}: {
  form: LetPropertyForm
  onChange: React.Dispatch<React.SetStateAction<LetPropertyForm>>
}) {
  const set = <K extends keyof LetPropertyForm>(
    field: K,
    value: LetPropertyForm[K]
  ) => onChange((prev) => ({ ...prev, [field]: value }))

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // accept only filters the picker; refuse anything else outright.
    if (file && validateUpload(file)) {
      e.target.value = ''
      return
    }
    if (file) set('proofFile', file.name)
  }

  return (
    <div className="div2-form-section">
      <div className="v2-form-grid">
        <div>
          <label className="field-label">Gross Rent (Annual)</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.grossRentAnnual || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('grossRentAnnual', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Declared Municipal Taxes</label>
          <div className="readonly-field div2-amount">{fmt(form.declaredMunicipalTax)}</div>
        </div>
        <div>
          <label className="field-label">Actual Municipal Taxes Paid</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.actualMunicipalTax || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('actualMunicipalTax', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Unrealized Rent</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.unrealizedRent || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('unrealizedRent', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Declared Interest on Housing Loan</label>
          <div className="readonly-field div2-amount">{fmt(form.declaredInterest)}</div>
        </div>
        <div>
          <label className="field-label">Actual Interest on Housing Loan</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.actualInterest || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('actualInterest', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Remarks</label>
          <input
            type="text"
            className="form-control"
            value={form.remarks}
            onChange={(e) => set('remarks', e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Proof</label>
          <label className="div2-upload-btn">
            Upload
            <input type="file" accept={UPLOAD_ACCEPT} style={{ display: 'none' }} onChange={handleFile} />
          </label>
          {form.proofFile && <div className="div2-file-name">{form.proofFile}</div>}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Proof Previous Employment Modal Content
   ═══════════════════════════════════════════ */

function ProofPrevEmploymentModalContent({
  form,
  onChange,
}: {
  form: PrevEmploymentForm
  onChange: React.Dispatch<React.SetStateAction<PrevEmploymentForm>>
}) {
  const set = <K extends keyof PrevEmploymentForm>(
    field: K,
    value: PrevEmploymentForm[K]
  ) => onChange((prev) => ({ ...prev, [field]: value }))

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // accept only filters the picker; refuse anything else outright.
    if (file && validateUpload(file)) {
      e.target.value = ''
      return
    }
    if (file) set('proofFile', file.name)
  }

  return (
    <div className="div2-form-section">
      <div className="v2-form-grid">
        <div>
          <label className="field-label">Previous Employer Name</label>
          <input
            type="text"
            className="form-control"
            value={form.employerName}
            onChange={(e) => set('employerName', e.target.value)}
          />
        </div>
        {/* Starts a new row so each declared/actual pair stays side by side
            below the half-width employer name. */}
        <div className="div2-row-start">
          <label className="field-label">Declared Income</label>
          <div className="readonly-field div2-amount">{fmt(form.declaredIncome)}</div>
        </div>
        <div>
          <label className="field-label">Actual Income from Previous Employment</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.actualIncome || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('actualIncome', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Declared TDS</label>
          <div className="readonly-field div2-amount">{fmt(form.declaredTds)}</div>
        </div>
        <div>
          <label className="field-label">Actual TDS by Previous Employer</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.actualTds || ''}
            placeholder="0.00"
            onChange={(e) => set('actualTds', parseFloat(e.target.value) || 0)}
          />
        </div>
        <div>
          <label className="field-label">Provident Fund</label>
          <input
            type="number"
            className="form-control div2-amount"
            value={form.providentFund || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('providentFund', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Remarks</label>
          <input
            type="text"
            className="form-control"
            value={form.remarks}
            onChange={(e) => set('remarks', e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Proof</label>
          <label className="div2-upload-btn">
            Upload
            <input type="file" accept={UPLOAD_ACCEPT} style={{ display: 'none' }} onChange={handleFile} />
          </label>
          {form.proofFile && <div className="div2-file-name">{form.proofFile}</div>}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Proof Tax Calculator Modal Content
   ═══════════════════════════════════════════ */

function ProofTaxCalcModalContent() {
  return (
    <div>
      {/* Header row */}
      <div className="v2-kv-row" style={{ borderBottom: '2px solid var(--faint)' }}>
        <span className="v2-kv-label" style={{ flex: 2, fontWeight: 600, color: 'var(--text)' }}>Particulars</span>
        <span className="v2-kv-value" style={{ flex: 1, textAlign: 'right' }}>New Regime</span>
        <span className="v2-kv-value" style={{ flex: 1, textAlign: 'right' }}>Old Regime</span>
      </div>
      {TAX_CALCULATOR.map((row, i) => {
        const isTotal = row.particular === 'Total Tax Payable'
        return (
          <div
            key={i}
            className={`v2-kv-row${isTotal ? ' div2-tax-total' : ''}`}
            style={isTotal ? { background: 'var(--panel)', borderRadius: 'var(--radius-sm)', padding: '12px 0' } : undefined}
          >
            <span className="v2-kv-label" style={{ flex: 2 }}>{row.particular}</span>
            <span className={`v2-kv-value${isTotal ? ' v2-kv-value--mint' : ''}`} style={{ flex: 1, textAlign: 'right' }}>
              {fmt(row.newRegime)}
            </span>
            <span className={`v2-kv-value${isTotal ? ' v2-kv-value--mint' : ''}`} style={{ flex: 1, textAlign: 'right' }}>
              {fmt(row.oldRegime)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
