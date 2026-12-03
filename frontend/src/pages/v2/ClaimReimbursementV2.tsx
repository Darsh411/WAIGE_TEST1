import { useState } from 'react'
import { UPLOAD_ACCEPT, validateUpload } from '../../utils/uploads'
import PageHeader from '../../components/PageHeader'
import AppIcon, { type AppIconName } from '../../components/AppIcon'
import '../../styles/v2-shared.css'
import { PopoverDateField } from '../../components/form'
import './ClaimReimbursementV2.css'

/* ─── helpers ─── */

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/* ─── types & static data ─── */

interface ClaimComponent {
  icon: AppIconName
  name: string
  eligible: number
  claimed: number
  pending: number
  rejected: number
}

const COMPONENTS: ClaimComponent[] = [
  { icon: 'heart',    name: 'Medical Reimbursement', eligible: 15000, claimed: 0, pending: 0, rejected: 0 },
  { icon: 'plane',    name: 'LTA',                   eligible: 40000, claimed: 0, pending: 0, rejected: 0 },
  { icon: 'utensils', name: 'Food Coupons',          eligible: 26400, claimed: 0, pending: 0, rejected: 0 },
  { icon: 'fuel',     name: 'Fuel',                  eligible: 19200, claimed: 0, pending: 0, rejected: 0 },
  { icon: 'phone',    name: 'Telephone',             eligible: 12000, claimed: 0, pending: 0, rejected: 0 },
  { icon: 'car',      name: 'Driver',                eligible: 10000, claimed: 0, pending: 0, rejected: 0 },
  { icon: 'package',  name: 'Other',                 eligible: 3400,  claimed: 0, pending: 0, rejected: 0 },
]

const PAY_PERIODS = [
  'January 2026', 'February 2026', 'March 2026',
  'April 2026', 'May 2026', 'June 2026',
  'July 2026', 'August 2026', 'September 2026',
  'October 2026', 'November 2026', 'December 2026',
]

interface ClaimForm {
  claimDate: string
  payPeriod: string
  claimAmount: string
  attachment: File | null
  notes: string
}

const emptyForm = (): ClaimForm => ({
  claimDate: new Date().toISOString().split('T')[0],
  payPeriod: 'June 2026',
  claimAmount: '',
  attachment: null,
  notes: '',
})

/* ─── component ─── */

export default function ClaimReimbursementV2() {
  const [components] = useState<ClaimComponent[]>(COMPONENTS)
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedName, setSelectedName] = useState('')
  const [form, setForm] = useState<ClaimForm>(emptyForm)

  /* derived totals */
  const totalEligible = components.reduce((s, c) => s + c.eligible, 0)
  const totalClaimed  = components.reduce((s, c) => s + c.claimed, 0)
  const totalPending  = components.reduce((s, c) => s + c.pending, 0)
  const totalRejected = components.reduce((s, c) => s + c.rejected, 0)

  /* modal helpers */
  const openModal = (name: string) => {
    setSelectedName(name)
    setForm(emptyForm())
    setModalOpen(true)
  }

  const closeModal = () => {
    setModalOpen(false)
    setSelectedName('')
  }

  const handleSubmit = () => {
    // future: submit to API
    closeModal()
  }

  /* find selected component for modal info strip */
  const selected = components.find((c) => c.name === selectedName)

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Claim Reimbursement" subtitle="FY 2025-2026" />

      {/* ─── Hero Stats ─── */}
      <div className="v2-hero">
        <div className="v2-hero-card">
          <div className="v2-hero-val v2-hero-val--violet">
            &#8377;{fmt(totalEligible)}
          </div>
          <div className="v2-hero-label">Total Eligible</div>
        </div>
        <div className="v2-hero-card v2-hero-card--mint">
          <div className="v2-hero-val v2-hero-val--mint">
            &#8377;{fmt(totalClaimed)}
          </div>
          <div className="v2-hero-label">Total Claimed</div>
        </div>
        <div className="v2-hero-card v2-hero-card--amber">
          <div className="v2-hero-val v2-hero-val--amber">
            &#8377;{fmt(totalPending)}
          </div>
          <div className="v2-hero-label">Pending</div>
        </div>
        <div className="v2-hero-card v2-hero-card--rose">
          <div className="v2-hero-val v2-hero-val--rose">
            &#8377;{fmt(totalRejected)}
          </div>
          <div className="v2-hero-label">Rejected</div>
        </div>
      </div>

      {/* ─── Bento Grid ─── */}
      <div className="v2-bento">
        {components.map((c) => {
          const balance = c.eligible - c.claimed
          const ratio = c.eligible > 0 ? c.claimed / c.eligible : 0

          return (
            <div
              key={c.name}
              className="v2-bento-card"
              onClick={() => openModal(c.name)}
            >
              <div className="v2-bento-top">
                <div className="v2-bento-icon"><AppIcon name={c.icon} size={22} /></div>
                <span className="v2-bento-arrow">&#8594;</span>
              </div>
              <div className="v2-bento-title">{c.name}</div>
              <div className="v2-bento-amount">&#8377;{fmt(c.eligible)}</div>
              <div className="v2-progress">
                <div
                  className={`v2-progress-fill${ratio > 0 ? ' v2-progress-fill--mint' : ''}`}
                  style={{ width: `${ratio * 100}%` }}
                />
              </div>
              <div className="v2-bento-footer">
                <span className="v2-bento-meta crv2-balance">
                  &#8377;{fmt(balance)} balance
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* ─── Claim Modal ─── */}
      {modalOpen && selected && (
        <div className="v2-overlay" onClick={closeModal}>
          <div className="v2-modal" onClick={(e) => e.stopPropagation()}>
            <div className="v2-modal-head">
              <div>
                <div className="v2-modal-title">
                  Claim &mdash; {selected.name}
                </div>
                <div className="v2-modal-subtitle">
                  Submit a new claim for this component
                </div>
              </div>
              <button className="v2-modal-close" onClick={closeModal}>
                &times;
              </button>
            </div>

            <div className="v2-modal-body">
              {/* Info strip */}
              <div className="v2-info-strip">
                <div className="v2-info-cell">
                  <span className="v2-info-label">Eligible</span>
                  <span className="v2-info-value">&#8377;{fmt(selected.eligible)}</span>
                </div>
                <div className="v2-info-cell">
                  <span className="v2-info-label">Already Claimed</span>
                  <span className="v2-info-value">&#8377;{fmt(selected.claimed)}</span>
                </div>
                <div className="v2-info-cell">
                  <span className="v2-info-label">Balance</span>
                  <span className="v2-info-value">
                    &#8377;{fmt(selected.eligible - selected.claimed)}
                  </span>
                </div>
              </div>

              {/* Form */}
              <div className="v2-form-grid">
                {/* Claim Date */}
                <div>
                  <span className="field-label di-req">Claim Date</span>
                  <PopoverDateField
                    value={form.claimDate}
                    onChange={(value) => setForm((f) => ({ ...f, claimDate: value }))}
                  />
                </div>

                {/* Pay Period */}
                <div>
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

                {/* Claim Amount */}
                <div>
                  <span className="field-label di-req">Claim Amount</span>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="0.00"
                    value={form.claimAmount}
                    onChange={(e) => setForm((f) => ({ ...f, claimAmount: e.target.value }))}
                  />
                </div>

                {/* Attachment */}
                <div>
                  <span className="field-label di-req">Attachment</span>
                  <label className="crv2-file-label">
                    <input
                      type="file"
                      accept={UPLOAD_ACCEPT}
                      className="crv2-file-input"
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
                    <span>{form.attachment ? form.attachment.name : 'Choose file...'}</span>
                  </label>
                </div>

                {/* Notes */}
                <div className="field-full">
                  <span className="field-label">Notes</span>
                  <textarea
                    className="form-control crv2-textarea"
                    placeholder="Add a note for this claim..."
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="v2-modal-footer">
              <button className="form-btn form-btn-secondary" onClick={closeModal}>
                Cancel
              </button>
              <button
                className="cta-btn"
                /* Every field carrying a red asterisk is enforced here, so the
                   marker cannot promise a requirement the form does not keep. */
                disabled={
                  !form.claimDate ||
                  !form.payPeriod ||
                  !form.claimAmount ||
                  !form.attachment
                }
                onClick={handleSubmit}
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
