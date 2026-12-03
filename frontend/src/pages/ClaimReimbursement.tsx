import { useState } from 'react'
import { UPLOAD_ACCEPT, validateUpload } from '../utils/uploads'
import PageHeader from '../components/PageHeader'
import AppIcon from '../components/AppIcon'
import Modal from '../components/Modal'
import { PopoverDateField } from '../components/form'
import './ClaimReimbursement.css'

interface ClaimRow {
  component: string
  annualPlan: number
  ytdEligibility: number
  lopAmount: number
  ytdClaimed: number
  unpaidPayable: number
  claimsUnderProcess: number
  availableTillDate: number
}

const CLAIMS: ClaimRow[] = [
  {
    component: 'Medical Reimbursement',
    annualPlan: 60000,
    ytdEligibility: 15000,
    lopAmount: 0,
    ytdClaimed: 0,
    unpaidPayable: 0,
    claimsUnderProcess: 0,
    availableTillDate: 45000,
  },
  {
    component: 'Telephone Allowance',
    annualPlan: 24000,
    ytdEligibility: 6000,
    lopAmount: 0,
    ytdClaimed: 0,
    unpaidPayable: 0,
    claimsUnderProcess: 0,
    availableTillDate: 18000,
  },
]

const PAY_PERIODS = [
  'January 2026', 'February 2026', 'March 2026', 'April 2026',
  'May 2026', 'June 2026',
]

function fmt(n: number) {
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function totals(rows: ClaimRow[]) {
  return rows.reduce(
    (acc, r) => ({
      annualPlan: acc.annualPlan + r.annualPlan,
      ytdEligibility: acc.ytdEligibility + r.ytdEligibility,
      lopAmount: acc.lopAmount + r.lopAmount,
      ytdClaimed: acc.ytdClaimed + r.ytdClaimed,
      unpaidPayable: acc.unpaidPayable + r.unpaidPayable,
      claimsUnderProcess: acc.claimsUnderProcess + r.claimsUnderProcess,
      availableTillDate: acc.availableTillDate + r.availableTillDate,
    }),
    { annualPlan: 0, ytdEligibility: 0, lopAmount: 0, ytdClaimed: 0, unpaidPayable: 0, claimsUnderProcess: 0, availableTillDate: 0 }
  )
}

export default function ClaimReimbursement() {
  const total = totals(CLAIMS)
  const [claimFor, setClaimFor] = useState<string | null>(null)
  const [form, setForm] = useState({
    claimDate: new Date().toISOString().split('T')[0],
    payPeriod: 'June 2026',
    claimAmount: '',
    notes: '',
    attachment: null as File | null,
  })

  const openClaim = (component: string) => {
    setClaimFor(component)
    setForm({
      claimDate: new Date().toISOString().split('T')[0],
      payPeriod: 'June 2026',
      claimAmount: '',
      notes: '',
      attachment: null,
    })
  }

  const closeClaim = () => setClaimFor(null)

  return (
    <div className="page-enter">
      <PageHeader title="Claim Reimbursement" />

      {/* Summary stats */}
      <div className="cr-stats">
        <div className="cr-stat cr-stat--violet">
          <span className="cr-stat-value">₹{fmt(total.annualPlan)}</span>
          <span className="cr-stat-label">Annual Plan</span>
        </div>
        <div className="cr-stat cr-stat--mint">
          <span className="cr-stat-value">₹{fmt(total.availableTillDate)}</span>
          <span className="cr-stat-label">Available</span>
        </div>
        <div className="cr-stat cr-stat--amber">
          <span className="cr-stat-value">₹{fmt(total.claimsUnderProcess)}</span>
          <span className="cr-stat-label">Under Process</span>
        </div>
        <div className="cr-stat cr-stat--rose">
          <span className="cr-stat-value">₹{fmt(total.ytdClaimed)}</span>
          <span className="cr-stat-label">YTD Claimed</span>
        </div>
      </div>

      {/* Component cards */}
      <div className="cr-cards">
        {CLAIMS.map((r) => (
          <div key={r.component} className="cr-card">
            <div className="cr-card-head">
              <span className="cr-card-name">{r.component}</span>
              <button className="pill-btn pill-btn-violet" onClick={() => openClaim(r.component)}>
                Enter Claims
              </button>
            </div>
            <div className="cr-card-grid">
              <div className="cr-cell">
                <span className="cr-cell-label">Annual Plan (A)</span>
                <span className="cr-cell-value">₹{fmt(r.annualPlan)}</span>
              </div>
              <div className="cr-cell">
                <span className="cr-cell-label">YTD Eligibility (B)</span>
                <span className="cr-cell-value">₹{fmt(r.ytdEligibility)}</span>
              </div>
              <div className="cr-cell">
                <span className="cr-cell-label">LOP Amount (C)</span>
                <span className="cr-cell-value">₹{fmt(r.lopAmount)}</span>
              </div>
              <div className="cr-cell">
                <span className="cr-cell-label">YTD Claimed (D)</span>
                <span className="cr-cell-value">₹{fmt(r.ytdClaimed)}</span>
              </div>
              <div className="cr-cell">
                <span className="cr-cell-label">Unpaid Amount (E)</span>
                <span className="cr-cell-value">₹{fmt(r.unpaidPayable)}</span>
              </div>
              <div className="cr-cell">
                <span className="cr-cell-label">Under Process (F)</span>
                <span className="cr-cell-value">₹{fmt(r.claimsUnderProcess)}</span>
              </div>
              <div className="cr-cell cr-cell--highlight">
                <span className="cr-cell-label">Available (G)</span>
                <span className="cr-cell-value cr-cell-mint">₹{fmt(r.availableTillDate)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Claim Request Dialog */}
      <Modal
        open={!!claimFor}
        title="Claim Request"
        onClose={closeClaim}
        width={780}
        footer={
          <>
            <button className="form-btn form-btn-secondary" onClick={closeClaim}>
              Save
            </button>
            <button className="cta-btn" onClick={closeClaim}>
              Submit
            </button>
          </>
        }
      >
        <div className="cr-form-grid">
          <div className="cr-field">
            <span className="field-label di-req">Claim Date</span>
            <PopoverDateField
              value={form.claimDate}
              onChange={(v) => setForm((f) => ({ ...f, claimDate: v }))}
            />
          </div>
          <div className="cr-field">
            <span className="field-label di-req">Pay Period</span>
            <select
              className="form-control"
              value={form.payPeriod}
              onChange={(e) => setForm((f) => ({ ...f, payPeriod: e.target.value }))}
            >
              {PAY_PERIODS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="cr-field">
            <span className="field-label di-req">Pay Components</span>
            <div className="readonly-field">{claimFor?.toUpperCase()}</div>
          </div>
          <div className="cr-field">
            <span className="field-label di-req">Attach Claim Document</span>
            {form.attachment ? (
              <div className="cr-file-attached">
                <span className="cr-file-name">{form.attachment.name}</span>
                <button
                  type="button"
                  className="cr-file-remove"
                  onClick={() => setForm((f) => ({ ...f, attachment: null }))}
                  aria-label="Remove file"
                >
                  ×
                </button>
              </div>
            ) : (
              <label className="cr-file-label">
                <input
                  type="file"
                  accept={UPLOAD_ACCEPT}
                  className="cr-file-input"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null
                    // accept only filters the picker; re-check the choice.
                    if (picked && validateUpload(picked)) {
                      e.target.value = ''
                      return
                    }
                    setForm((f) => ({ ...f, attachment: picked }))
                  }}
                />
                <span className="cr-file-display"><AppIcon name="paperclip" size={12} /> Choose file</span>
              </label>
            )}
          </div>
          <div className="cr-field">
            <span className="field-label di-req">Claim Amount</span>
            <input
              type="number"
              className="form-control"
              placeholder="0.00"
              value={form.claimAmount}
              onChange={(e) => setForm((f) => ({ ...f, claimAmount: e.target.value }))}
            />
          </div>
          <div className="cr-field cr-field-wide">
            <span className="field-label">Notes</span>
            <input
              type="text"
              className="form-control"
              placeholder="Add a note for this claim..."
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
