import { useMemo, useState } from 'react'
import PageHeader from '../../components/PageHeader'
import AppIcon from '../../components/AppIcon'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import { useEmployee } from '../../context/employee-context'
import DataState from '../../components/DataState'
import type { VpfDeclarationItem } from '../../types/employee'
import { formatPayPeriod, pickNumber, pickString } from '../../utils/apiFields'
import { formatDate, formatMonthLong } from '../../components/reports'
import {
  FORMS,
  formsService,
  headerRow,
  toSubmitError,
} from '../../services/forms.service'
import type { FormSubmitError } from '../../types/forms'
import '../../styles/v2-shared.css'
import './VPFDeclarationsV2.css'
import PageLoader from '../../components/PageLoader'

interface VPFEntry {
  id: string
  /** The API's own recordid, or null when it sent none. Only a real id
   *  may be submitted as `recordid` — an index would update the wrong
   *  row, or a row that does not exist. */
  recordId: string | null
  month: string
  // null = the API didn't send this field, which renders as '—' rather than a
  // fabricated ₹0.00.
  vpfSalary: number | null
  vpfPct: number | null
  calculatedAmount: number | null
  /** effectfrom — the date the declaration takes effect. */
  effectiveFrom: string | null
  /** Only what the API sends; never a default like 'Active'. */
  status: string | null
}

/* Map an API record onto the card model.
 *
 * Column names differ between the documented sample and the live payload
 * (vpf_per / VPF_PER / percentage, cal_amount / calculated_amount, …), so every
 * field is read through a candidate list plus a shape pattern — see
 * utils/apiFields.ts. Add a name to the relevant list when a new spelling
 * turns up; nothing else needs to change.
 */
const toEntry = (r: VpfDeclarationItem, i: number): VPFEntry => ({
  id: String(pickString(r, ['recordid', 'record_id', 'id', 'vpf_id', 'declaration_id', 'slno', 'srno']) ?? i),
  recordId: pickString(r, ['recordid', 'record_id', 'id', 'vpf_id', 'declaration_id', 'slno', 'srno']),
  month: formatPayPeriod(
    pickString(
      r,
      ['payperiod', 'pay_period', 'salary_month', 'month', 'period', 'monthyear'],
      /^(pay|salary|payroll)?(period|month|monthyear)$/
    )
  ),
  vpfSalary: pickNumber(
    r,
    ['vpf_salary', 'vpfsalary', 'salary', 'basic_salary', 'basic', 'gross_salary'],
    /^(vpf|basic|gross|emp|employee)?salary$/
  ),
  vpfPct: pickNumber(
    r,
    ['vpf_per', 'vpf_pct', 'vpf_percentage', 'vpf_percent', 'percentage', 'percent'],
    /^(vpf|emp|employee)?(per|pct|perc|percent|percentage)$/
  ),
  calculatedAmount: pickNumber(
    r,
    ['cal_amount', 'calculated_amount', 'vpf_amount', 'vpfamount', 'amount', 'vpf_value'],
    /^(vpf|cal|calc|calculated|emp|employee)?(amount|amt|value)$/
  ),
  effectiveFrom: pickString(r, ['effectfrom', 'effective_from', 'efffrom']),
  status: pickString(r, ['status', 'decl_status', 'declaration_status']),
})

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Amount, or an em dash when the API didn't send the field at all. */
const money = (n: number | null) => (n === null ? '—' : `₹${fmt(n)}`)

type ModalState = null | 'new' | string

export default function VPFDeclarationsV2() {
  const { employeeId, employeeName, payPeriod } = useEmployee()
  // The month payroll is currently running — the declaration always
  // belongs to it, so it is shown rather than chosen.
  const currentMonth = payPeriod ? formatMonthLong(`${payPeriod}-01`) : ''
  // Existing declarations from the API (read-only). New/edit stays local since
  // there is no write endpoint.
  const { data: vpfData, loading, error, reload } = useApiResource<VpfDeclarationItem[]>(
    () => employeeService.vpfDeclaration(),
    []
  )
  // API rows render as soon as they arrive; once the user adds, edits or removes
  // something, the local list takes over (there is no write endpoint, so those
  // edits live for the session only).
  const apiEntries = useMemo(() => (vpfData ?? []).map(toEntry), [vpfData])
  const [localEntries, setLocalEntries] = useState<VPFEntry[] | null>(null)
  const entries = localEntries ?? apiEntries
  const updateEntries = (fn: (prev: VPFEntry[]) => VPFEntry[]) =>
    setLocalEntries((prev) => fn(prev ?? apiEntries))

  const [modal, setModal] = useState<ModalState>(null)
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [submitError, setSubmitError] = useState<FormSubmitError | null>(null)
  const [submitted, setSubmitted] = useState<string | null>(null)
  const [form, setForm] = useState({
    month: currentMonth,
    vpfSalary: 0,
    declarationType: '',
    // Held as text: '' shows the placeholder instead of a 0 the user has to
    // clear before typing.
    vpfAmount: '',
    vpfPct: '',
  })

  // Salary is payroll's figure, not ours: reuse the most recent one the API
  // sent rather than seeding a made-up default on a new declaration.
  // Salary month, salary and PRAN all come from the declaration rows the API
  // returns — apiEntries, not `entries`, so a local edit can never become the
  // seed for the next declaration. The employee context's pay period is only a
  // fallback for the very first declaration, when the API has no rows yet.
  const latestMonth = apiEntries.find((e) => e.month)?.month ?? currentMonth
  const latestSalary =
    apiEntries.find((e) => e.vpfSalary !== null)?.vpfSalary ?? 0
  const calculatedAmount =
    form.declarationType === 'PERCENTAGE'
      ? (form.vpfSalary * (Number(form.vpfPct) || 0)) / 100
      : Number(form.vpfAmount) || 0

  const totalVpf = entries.reduce((s, e) => s + (e.calculatedAmount ?? 0), 0)

  const openEdit = (entry: VPFEntry) => {
    setModal(entry.id)
    setForm({
      month: entry.month,
      vpfSalary: entry.vpfSalary ?? 0,
      // A live percentage means it was declared by percentage; '0.00' with an
      // amount (as the API returns for amount declarations) means by amount.
      declarationType: entry.vpfPct ? 'PERCENTAGE' : 'AMOUNT',
      vpfAmount: entry.calculatedAmount ? String(entry.calculatedAmount) : '',
      vpfPct: entry.vpfPct ? String(entry.vpfPct) : '',
    })
  }

  const openNew = () => {
    setModal('new')
    setForm({
      month: latestMonth,
      vpfSalary: latestSalary,
      declarationType: '',
      vpfAmount: '',
      vpfPct: '',
    })
  }

  const close = () => {
    setModal(null)
    setSubmitError(null)
  }

  // POST /v1/execute, struct `vpfde`. The API takes the declaration type and
  // whichever of amount/percentage it applies to — the other is sent empty,
  // exactly as the reference payload does.
  const handleSubmit = async () => {
    setSubmitError(null)

    const byPercent = form.declarationType === 'PERCENTAGE'
    const declared = byPercent ? form.vpfPct : form.vpfAmount

    /* Empty values are what the server chokes on — it answers 500 rather than
     * naming the field — so they are caught here instead. */
    if (!form.declarationType || !declared) {
      setSubmitError({
        message: byPercent
          ? 'Enter the VPF percentage.'
          : form.declarationType
            ? 'Enter the VPF amount.'
            : 'Choose a declaration type.',
        fields: {},
        raw: [],
      })
      return
    }

    /* One declaration per pay period: the API rejects a second insert for the
     * same month with `dupchk`. If a row already exists for the month being
     * submitted, this is an update to that row — whether the user came in via
     * Edit or via New. */
    const forThisMonth =
      apiEntries.find((e) => e.recordId && e.month === form.month)?.recordId ?? null
    const editing = entries.find((e) => e.id === modal)?.recordId ?? forThisMonth

    setSubmitting(true)
    try {
      const res = await formsService.execute(
        FORMS.vpfDeclaration,
        headerRow({
          dec_typ: form.declarationType,
          // Both boxes stay editable, but only the figure the declaration type
          // applies to is submitted; the other goes empty, as in the reference
          // payload. Sending both would contradict dec_typ.
          vpf_amt: byPercent ? '' : form.vpfAmount,
          vpf_per: byPercent ? form.vpfPct : '',
        }),
        editing ? { recordid: editing } : {}
      )
      setSubmitted(res.docno ?? (res.id != null ? String(res.id) : 'Saved'))
      setLocalEntries(null)
      reload()
      close()
    } catch (err) {
      setSubmitError(toSubmitError(err))
    } finally {
      setSubmitting(false)
    }
  }

  /* POST /v1/delete, struct `vpfde`. Only a real recordid can be deleted — a
   * row the API never gave a key to exists nowhere but this session, so it is
   * simply dropped from the list. */
  const removeEntry = async (id: string) => {
    const entry = entries.find((e) => e.id === id)
    if (!entry?.recordId) {
      updateEntries((prev) => prev.filter((e) => e.id !== id))
      close()
      return
    }

    setSubmitError(null)
    setDeleting(true)
    try {
      await formsService.remove(FORMS.vpfDeclaration, entry.recordId)
      // Refetch rather than splice: the server decides what remains.
      setLocalEntries(null)
      reload()
      close()
    } catch (err) {
      setSubmitError(toSubmitError(err))
    } finally {
      setDeleting(false)
    }
  }

  const isEditing = modal !== null && modal !== 'new'

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="page-enter">
      <PageHeader
        title="VPF Declarations"
        subtitle="Voluntary Provident Fund"
      />

      {/* Hero stats */}
      <div className="v2-hero">
        <div className="v2-hero-card">
          <div className="v2-hero-val">{entries.length}</div>
          <div className="v2-hero-label">Total Declarations</div>
        </div>
        <div className="v2-hero-card v2-hero-card--mint">
          <div className="v2-hero-val v2-hero-val--mint">{'₹'}{fmt(totalVpf)}</div>
          <div className="v2-hero-label">Total VPF</div>
        </div>
      </div>

      {submitted && (
        <p className="v2-submit-msg v2-submit-msg--ok" role="status">
          <AppIcon name="check" size={14} /> Declaration submitted — {submitted}
        </p>
      )}

      {/* Action bar */}
      <div className="vpfv2-toolbar">
        <span className="vpfv2-toolbar-label">VPF Declarations</span>
        <button className="v2-fab" onClick={openNew}>+ New Declaration</button>
      </div>

      <DataState
        loading={loading}
        error={error}
        onRetry={reload}
        loadingText="Loading VPF declarations…"
      />

      {/* Card list */}
      {entries.length > 0 ? (
        <div className="v2-card-list">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="v2-card-item"
              onClick={() => openEdit(entry)}
            >
              <div className="v2-card-icon"><AppIcon name="calendar" size={18} /></div>
              <div className="v2-card-body">
                <div className="v2-card-title">{entry.month || 'Not set'}</div>
                <div className="v2-card-desc">
                  {entry.vpfSalary
                    ? `${entry.vpfPct ?? 0}% of ₹${fmt(entry.vpfSalary)}`
                    : entry.vpfPct !== null
                      ? `${entry.vpfPct}% VPF`
                      : 'VPF declaration'}
                </div>
              </div>
              <div className="v2-card-end">
                <div className="v2-card-amount">{money(entry.calculatedAmount)}</div>
                {/* Effective-from and status are shown only when the API sends
                    them — no invented 'Active'. */}
                {entry.effectiveFrom && (
                  <span className="v2-card-sub">
                    w.e.f. {formatDate(entry.effectiveFrom.slice(0, 10))}
                  </span>
                )}
                {entry.status && (
                  <span className="v2-card-tag v2-card-tag--mint">
                    {entry.status.toUpperCase()}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="v2-empty">
          <span className="v2-empty-icon"><AppIcon name="file" size={22} /></span>
          <span>No declarations yet</span>
          <button className="v2-fab" onClick={openNew}>+ Add your first declaration</button>
        </div>
      )}

      {/* Overlay modal */}
      {modal !== null && (
        <div className="v2-overlay" onClick={close}>
          <div className="v2-modal" onClick={(e) => e.stopPropagation()}>
            <div className="v2-modal-head">
              <div>
                <div className="v2-modal-title">
                  {isEditing ? 'Edit Declaration' : 'New Declaration'}
                </div>
                <div className="v2-modal-subtitle">VPF Declaration Details</div>
              </div>
              <button className="v2-modal-close" onClick={close}>{'×'}</button>
            </div>

            {/* Field order and edit permissions mirror the payroll system's own
                VPF Declaration form: only the declaration type and its matching
                amount/percentage are typed — salary comes from payroll and the
                calculated amount is derived. */}
            <div className="v2-modal-body">
              <div className="v2-form-grid">
                <div>
                  <label className="field-label">Employee ID</label>
                  <div className="readonly-field">{employeeId ?? '—'}</div>
                </div>

                <div>
                  <label className="field-label">Employee Name</label>
                  <div className="readonly-field">{employeeName ?? '—'}</div>
                </div>

                <div>
                  <label className="field-label">Salary Month</label>
                  <div className="readonly-field">{form.month || '—'}</div>
                </div>

                <div>
                  <label className="field-label">VPF Salary</label>
                  <div className="readonly-field v2-num">
                    {form.vpfSalary ? fmt(form.vpfSalary) : '—'}
                  </div>
                </div>

                <div>
                  <label className="field-label di-req">Declaration Type</label>
                  {/* Values are the API's own: PERCENTAGE / AMOUNT. */}
                  <select
                    className="form-control"
                    value={form.declarationType}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, declarationType: e.target.value }))
                    }
                  >
                    <option value="">-- Select --</option>
                    <option value="PERCENTAGE">PERCENTAGE</option>
                    <option value="AMOUNT">AMOUNT</option>
                  </select>
                </div>

                {/* Both stay editable; the declaration type decides which figure
                    payroll applies. Whatever is typed is what gets submitted. */}
                <div>
                  <label className="field-label">VPF Amount</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    className="form-control v2-num"
                    placeholder="0.00"
                    value={form.vpfAmount}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setForm((f) => ({ ...f, vpfAmount: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="field-label">VPF %</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    className="form-control v2-num"
                    placeholder="0.00"
                    value={form.vpfPct}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setForm((f) => ({ ...f, vpfPct: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="field-label">Calculated Amount</label>
                  <div className="readonly-field v2-num">
                    {form.vpfPct || form.vpfAmount ? fmt(calculatedAmount) : '—'}
                  </div>
                </div>
              </div>
            </div>

            {submitError && (
              <p className="v2-submit-msg v2-submit-msg--error" role="alert">
                {submitError.message}
                {submitError.raw.length > 0 && (
                  <span className="v2-submit-fields">
                    {submitError.raw
                      .map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`)
                      .join(' · ')}
                  </span>
                )}
              </p>
            )}

            {/* Secondary actions first, Submit last — the confirming button
                sits bottom-right on every form. See .form-actions. */}
            <div className="v2-modal-footer">
              <button
                type="button"
                className="form-btn form-btn-secondary"
                onClick={close}
                disabled={deleting}
              >
                Cancel
              </button>
              {isEditing && (
                <button
                  type="button"
                  className="pill-btn pill-btn-rose"
                  onClick={() => removeEntry(modal)}
                  disabled={submitting || deleting}
                >
                  {deleting ? 'Removing…' : 'Remove'}
                </button>
              )}
              <button
                type="button"
                className="cta-btn"
                onClick={handleSubmit}
                disabled={submitting || deleting}
              >
                {submitting ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
