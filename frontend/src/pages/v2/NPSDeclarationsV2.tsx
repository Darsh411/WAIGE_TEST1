import { useMemo, useState } from 'react'
import PageHeader from '../../components/PageHeader'
import AppIcon from '../../components/AppIcon'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import { useEmployee } from '../../context/employee-context'
import DataState from '../../components/DataState'
import type { NpsDeclarationItem } from '../../types/employee'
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

interface NPSEntry {
  id: string
  /** The API's own recordid, or null when it sent none. Only a real id
   *  may be submitted as `recordid` — an index would update the wrong
   *  row, or a row that does not exist. */
  recordId: string | null
  month: string
  // null = the API didn't send this field, which renders as '—' rather than a
  // fabricated ₹0.00.
  npsSalary: number | null
  npsPct: number | null
  npsAmount: number | null
  pran: string
  /** effectfrom — the date the declaration takes effect. */
  effectiveFrom: string | null
  /** Only what the API sends; never a default like 'Active'. */
  status: string | null
}

/* Map an API record onto the card model.
 *
 * Column names differ between the documented sample and the live payload
 * (nps_amount / NPS_AMOUNT / amount, payperiod / salary_month, …), so every
 * field is read through a candidate list plus a shape pattern — see
 * utils/apiFields.ts. Add a name to the relevant list when a new spelling
 * turns up; nothing else needs to change.
 */
const toEntry = (r: NpsDeclarationItem, i: number): NPSEntry => ({
  id: String(pickString(r, ['recordid', 'record_id', 'id', 'nps_id', 'declaration_id', 'slno', 'srno']) ?? i),
  recordId: pickString(r, ['recordid', 'record_id', 'id', 'nps_id', 'declaration_id', 'slno', 'srno']),
  month: formatPayPeriod(
    pickString(
      r,
      ['payperiod', 'pay_period', 'salary_month', 'month', 'period', 'monthyear'],
      /^(pay|salary|payroll)?(period|month|monthyear)$/
    )
  ),
  npsSalary: pickNumber(
    r,
    ['nps_salary', 'npssalary', 'salary', 'basic_salary', 'basic', 'gross_salary'],
    /^(nps|basic|gross|emp|employee)?salary$/
  ),
  npsPct: pickNumber(
    r,
    ['nps_per', 'nps_pct', 'nps_percentage', 'nps_percent', 'percentage', 'percent'],
    /^(nps|emp|employee)?(per|pct|perc|percent|percentage)$/
  ),
  npsAmount: pickNumber(
    r,
    ['nps_amount', 'npsamount', 'cal_amount', 'calculated_amount', 'amount', 'nps_value'],
    /^(nps|cal|calc|calculated|emp|employee)?(amount|amt|value)$/
  ),
  pran: pickString(r, ['pran', 'pran_no', 'pran_number', 'prannumber'], /pran/) ?? '',
  effectiveFrom: pickString(r, ['effectfrom', 'effective_from', 'efffrom']),
  status: pickString(r, ['status', 'decl_status', 'declaration_status']),
})

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Amount, or an em dash when the API didn't send the field at all. */
const money = (n: number | null) => (n === null ? '—' : `₹${fmt(n)}`)

type ModalState = null | 'new' | string

export default function NPSDeclarationsV2() {
  const { employeeId, employeeName, payPeriod } = useEmployee()
  // The month payroll is currently running — the declaration always
  // belongs to it, so it is shown rather than chosen.
  const currentMonth = payPeriod ? formatMonthLong(`${payPeriod}-01`) : ''
  // Existing declarations from the API (read-only). New/edit stays local since
  // there is no write endpoint.
  const { data: npsData, loading, error, reload } = useApiResource<NpsDeclarationItem[]>(
    () => employeeService.npsDeclaration(),
    []
  )
  // API rows render as soon as they arrive; once the user adds, edits or removes
  // something, the local list takes over (there is no write endpoint, so those
  // edits live for the session only).
  const apiEntries = useMemo(() => (npsData ?? []).map(toEntry), [npsData])
  const [localEntries, setLocalEntries] = useState<NPSEntry[] | null>(null)
  const entries = localEntries ?? apiEntries
  const updateEntries = (fn: (prev: NPSEntry[]) => NPSEntry[]) =>
    setLocalEntries((prev) => fn(prev ?? apiEntries))

  const [modal, setModal] = useState<ModalState>(null)
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [submitError, setSubmitError] = useState<FormSubmitError | null>(null)
  const [submitted, setSubmitted] = useState<string | null>(null)
  const [form, setForm] = useState({
    month: currentMonth,
    npsSalary: 0,
    // Held as text: '' shows the placeholder instead of a 0 the user has to
    // clear before typing.
    npsPct: '',
    pran: '',
  })

  // Salary is payroll's figure, not ours: reuse the most recent one the API
  // sent rather than seeding a made-up default on a new declaration.
  // Salary month, salary and PRAN all come from the declaration rows the API
  // returns — apiEntries, not `entries`, so a local edit can never become the
  // seed for the next declaration. The employee context's pay period is only a
  // fallback for the very first declaration, when the API has no rows yet.
  const latestMonth = apiEntries.find((e) => e.month)?.month ?? currentMonth
  const latestSalary =
    apiEntries.find((e) => e.npsSalary !== null)?.npsSalary ?? 0
  // PRAN is the employee's permanent number, so a new declaration starts with
  // whatever the API already holds rather than an empty box.
  const latestPran = apiEntries.find((e) => e.pran)?.pran ?? ''
  const npsAmount = (form.npsSalary * (Number(form.npsPct) || 0)) / 100
  const totalNps = entries.reduce((s, e) => s + (e.npsAmount ?? 0), 0)

  const openEdit = (entry: NPSEntry) => {
    setModal(entry.id)
    setForm({
      month: entry.month,
      npsSalary: entry.npsSalary ?? 0,
      npsPct: entry.npsPct ? String(entry.npsPct) : '',
      pran: entry.pran || latestPran,
    })
  }

  const openNew = () => {
    setModal('new')
    setForm({
      month: latestMonth,
      npsSalary: latestSalary,
      npsPct: '',
      pran: latestPran,
    })
  }

  const close = () => {
    setModal(null)
    setSubmitError(null)
  }

  // POST /v1/execute, struct `npsde` — the declaration is the percentage and
  // the PRAN; the API derives the amount. The list refreshes from
  // /employees/nps-declaration once the write succeeds.
  const handleSubmit = async () => {
    setSubmitError(null)

    /* Empty values are what the server chokes on — it answers 500 rather than
     * naming the field — so they are caught here instead. */
    if (!form.npsPct || !form.pran.trim()) {
      setSubmitError({
        message: 'Enter both the NPS percentage and the PRAN number.',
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
        FORMS.npsDeclaration,
        headerRow({
          ddnps_per: form.npsPct,
          pran: form.pran,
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

  /* POST /v1/delete, struct `npsde`. Only a real recordid can be deleted — a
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
      await formsService.remove(FORMS.npsDeclaration, entry.recordId)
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
        title="NPS Declarations"
        subtitle="National Pension System"
      />

      {/* Hero stats */}
      <div className="v2-hero">
        <div className="v2-hero-card">
          <div className="v2-hero-val">{entries.length}</div>
          <div className="v2-hero-label">Total Declarations</div>
        </div>
        <div className="v2-hero-card v2-hero-card--mint">
          <div className="v2-hero-val v2-hero-val--mint">{'₹'}{fmt(totalNps)}</div>
          <div className="v2-hero-label">Total NPS</div>
        </div>
      </div>

      {submitted && (
        <p className="v2-submit-msg v2-submit-msg--ok" role="status">
          <AppIcon name="check" size={14} /> Declaration submitted — {submitted}
        </p>
      )}

      {/* Action bar */}
      <div className="vpfv2-toolbar">
        <span className="vpfv2-toolbar-label">NPS Declarations</span>
        <button className="v2-fab" onClick={openNew}>+ New Declaration</button>
      </div>

      <DataState
        loading={loading}
        error={error}
        onRetry={reload}
        loadingText="Loading NPS declarations…"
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
                  {[
                    entry.npsSalary
                      ? `${entry.npsPct ?? 0}% of ₹${fmt(entry.npsSalary)}`
                      : entry.npsPct
                        ? `${entry.npsPct}% NPS`
                        : null,
                    entry.pran ? `PRAN: ${entry.pran}` : null,
                  ]
                    .filter(Boolean)
                    .join(' | ') || 'NPS declaration'}
                </div>
              </div>
              <div className="v2-card-end">
                <div className="v2-card-amount">{money(entry.npsAmount)}</div>
                {/* Effective-from and status are shown only when the API sends
                    them — no invented 'Active'. */}
                {entry.effectiveFrom && (
                  <span className="v2-card-sub">
                    w.e.f. {formatDate(entry.effectiveFrom.slice(0, 10))}
                  </span>
                )}
                {entry.status && (
                  <span
                    className={`v2-card-tag ${
                      entry.status === 'Active'
                        ? 'v2-card-tag--mint'
                        : 'v2-card-tag--amber'
                    }`}
                  >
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
                <div className="v2-modal-subtitle">NPS Declaration Details</div>
              </div>
              <button className="v2-modal-close" onClick={close}>{'×'}</button>
            </div>

            {/* Field order and edit permissions mirror the payroll system's own
                NPS Declaration form: only the percentage and PRAN are typed —
                salary comes from payroll and the contribution is derived. */}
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
                  <label className="field-label">NPS Salary</label>
                  <div className="readonly-field v2-num">
                    {form.npsSalary ? fmt(form.npsSalary) : '—'}
                  </div>
                </div>

                <div>
                  <label className="field-label di-req">NPS Percentage</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    className="form-control v2-num"
                    placeholder="0.00"
                    value={form.npsPct}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, npsPct: e.target.value }))
                    }
                  />
                </div>

                <div>
                  <label className="field-label">NPS Contribution Amount</label>
                  <div className="readonly-field v2-num">
                    {form.npsSalary && form.npsPct ? fmt(npsAmount) : '—'}
                  </div>
                </div>

                <div className="field-full">
                  <label className="field-label di-req">PRAN Number</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Enter PRAN number"
                    value={form.pran}
                    onChange={(e) => setForm((f) => ({ ...f, pran: e.target.value }))}
                  />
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

            {/* Secondary actions first, Submit last — see .form-actions. */}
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
