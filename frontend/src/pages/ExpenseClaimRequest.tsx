import { useState, useCallback } from 'react'
import PageHeader from '../components/PageHeader'
import AppIcon from '../components/AppIcon'
import FileDropZone from '../components/FileDropZone'
import { PopoverDateField } from '../components/form'
import { useEmployee } from '../context/employee-context'
import { useLookup } from '../hooks/useLookup'
import {
  FORMS,
  formsService,
  gridParams,
  toSubmitError,
} from '../services/forms.service'
import type { FormSubmitError } from '../types/forms'
import './ExpenseClaimRequest.css'

/* Option lists as the payroll system defines them.
 *
 * Every value is submitted verbatim — `expcat` and `expsubcat` are matched on
 * the exact string — so these are the system's own labels, including the
 * misspelling in 'Accomodation Expenses'. Correct it here only when it is
 * corrected at source. */
const EXPENSE_CATEGORIES = [
  { value: 'Accomodation Expenses', label: 'Accomodation Expenses' },
  { value: 'Meal and Entertainment Expenses', label: 'Meal and Entertainment Expenses' },
]

/** Category of Place, per expense category. */
const PLACE_CATEGORIES: Record<string, { value: string; label: string }[]> = {
  'Accomodation Expenses': [{ value: 'State Capital', label: 'State Capital' }],
  'Meal and Entertainment Expenses': [
    { value: 'District Capital', label: 'District Capital' },
  ],
}

/** Expense Sub Category, per expense category. Fallback for /v1/lookup. */
const SUB_CATEGORIES: Record<string, { value: string; label: string }[]> = {
  'Accomodation Expenses': [
    { value: 'Food & Snacks', label: 'Food & Snacks' },
    { value: 'Homestay', label: 'Homestay' },
    { value: 'Hostel Accommodation', label: 'Hostel Accommodation' },
    { value: 'Room and Board', label: 'Room and Board' },
  ],
  'Meal and Entertainment Expenses': [
    { value: 'Breakfast', label: 'Breakfast' },
    { value: 'Dinner', label: 'Dinner' },
    { value: 'Lunch', label: 'Lunch' },
    { value: 'Snacks', label: 'Snacks' },
  ],
}

interface ExpenseRow {
  id: number
  /** Receipt for this line, uploaded as dc2.rowN.AxpFile_Statement. */
  file: File | null
  expenseDate: string
  billNumber: string
  placeCategory: string
  subCategory: string
  limitType: string
  limitAmount: number
  startDate: string
  endDate: string
  eligibleAmount: number
  claimAmount: string
  exceedAmount: number
}

function createRow(id: number): ExpenseRow {
  return {
    id,
    file: null,
    expenseDate: '',
    billNumber: '',
    placeCategory: '',
    subCategory: '',
    limitType: '',
    limitAmount: 0,
    startDate: '',
    endDate: '',
    eligibleAmount: 0,
    claimAmount: '',
    exceedAmount: 0,
  }
}

function fmt(n: number) {
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function ExpenseClaimRequest() {
  const { employeeId, employeeName } = useEmployee()
  const [category, setCategory] = useState('')
  const [rows, setRows] = useState<ExpenseRow[]>([createRow(1)])
  const [nextId, setNextId] = useState(2)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<FormSubmitError | null>(null)
  const [submitted, setSubmitted] = useState<string | null>(null)
  // Feedback: cap the Expense Detail table at 10 rows per page, all of them
  // visible at once — the page scrolls, the table does not. Submit still uses
  // the full `rows` list; pagination is purely for display + editing focus.
  const PAGE_SIZE = 10
  const [page, setPage] = useState(0)
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages - 1)
  const pageStart = currentPage * PAGE_SIZE
  const pageRows = rows.slice(pageStart, pageStart + PAGE_SIZE)

  const addRow = useCallback(() => {
    setRows((prev) => {
      const next = [...prev, createRow(nextId)]
      // Jump to the page containing the new row so the user sees it.
      setPage(Math.floor((next.length - 1) / PAGE_SIZE))
      return next
    })
    setNextId((n) => n + 1)
  }, [nextId])

  const removeRow = useCallback((id: number) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev))
  }, [])

  const updateRow = useCallback(
    (id: number, field: keyof Omit<ExpenseRow, 'id' | 'file'>, value: string | number) => {
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
    },
    []
  )

  const attachFile = useCallback((id: number, file: File) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, file } : r)))
  }, [])

  const handleReset = () => {
    setCategory('')
    setRows([createRow(1)])
    setNextId(2)
    setSubmitError(null)
    setSubmitted(null)
  }

  /* POST /v1/execute, struct `expcl`.
   *
   * The header (category, remarks, pay period) is dc1.row1 and each expense
   * line is a dc2 row. Receipts go as separate multipart parts named for their
   * cell — dc2.row1.AxpFile_Statement — which is why the row index, not the
   * row's local id, decides the part name. */
  const handleSubmit = async () => {
    setSubmitError(null)
    setSubmitted(null)
    setSubmitting(true)

    /* Only rows the user actually filled in are sent. A blank row reaches the
     * server as an empty date and an empty amount, which it fails to parse —
     * that surfaces as a 500 rather than a field error, so it is caught here. */
    const filled = rows.filter(
      (row) => row.expenseDate || row.subCategory || row.claimAmount || row.file
    )

    const missing = filled.some(
      (row) => !row.expenseDate || !row.subCategory || !row.claimAmount
    )
    // File attachment is marked mandatory in the table header (di-req), so
    // enforce it here — otherwise the star lies and the claim goes through
    // without a receipt. See feedback.
    const missingFile = filled.some((row) => !row.file)
    if (filled.length === 0 || missing || missingFile) {
      setSubmitting(false)
      setSubmitError({
        message: missingFile && !missing
          ? 'Attach a receipt file for every expense row.'
          : 'Every expense row needs a date, a sub category, a claim amount and a receipt file.',
        fields: {},
        raw: [],
      })
      return
    }

    const detail = filled.map((row) => ({
      expdate: row.expenseDate,
      expsubcat: row.subCategory,
      expamt: String(row.claimAmount),
      // The reference payload keeps this empty — the file travels as its own
      // multipart part, and sending the name here confuses the handler.
      AxpFile_Statement: '',
    }))

    // Part names follow the row's position in what is submitted, so they line
    // up with dc2.row1, dc2.row2 … above.
    const files: Record<string, File> = {}
    filled.forEach((row, i) => {
      if (row.file) files[`dc2.row${i + 1}.AxpFile_Statement`] = row.file
    })

    // `remarks` is not collected on this screen (it has no field), so the
    // header sends it empty rather than inventing a value.
    const params = gridParams(
      { expcat: category, remarks: '', spayperiod: '' },
      detail
    )

    try {
      /* Multipart only when a receipt is attached — the /execute contract says
       * to use it "with file upload", plain JSON otherwise. Keeping the JSON
       * path also isolates the upload: if a claim submits without a receipt but
       * fails with one, the file handling is the difference. */
      const res =
        Object.keys(files).length > 0
          ? await formsService.executeWithFiles(FORMS.expenseClaim, params, files)
          : await formsService.execute(FORMS.expenseClaim, params)
      setSubmitted(res.docno ?? (res.id != null ? String(res.id) : 'Submitted'))
      handleReset()
    } catch (err) {
      setSubmitError(toSubmitError(err))
    } finally {
      setSubmitting(false)
    }
  }

  /* POST /v1/lookup, struct `expcl`, field `expsubcat` — which sub categories
   * exist depends on the category chosen above, so the server decides rather
   * than the table at the top of this file.
   *
   * Category of Place is deliberately left on its static list: it is displayed
   * but never submitted, so its API field name is unknown and a lookup would
   * fire a failing request on every category change. Wire it up once the
   * struct names that column. */
  const { options: subCategoryOptions, loading: subCatsLoading } = useLookup(
    FORMS.expenseClaim,
    'expsubcat',
    { expcat: category },
    SUB_CATEGORIES[category] ?? []
  )
  const placeOptions = PLACE_CATEGORIES[category] ?? []

  return (
    <div className="page-enter wide-page ecr-page">
      <PageHeader title="Expense Claim Request" />

      {/* Employee Info */}
      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Claim Details</span>
          <span className="chip chip-warn">Initiate</span>
        </div>
        <div className="g-card-body">
          <div className="ecr-info-grid">
            <div className="ecr-field">
              <span className="field-label di-req">Expense Category</span>
              <select
                className="form-control"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value)
                  // Both dependent cells belong to the old category.
                  setRows((prev) =>
                    prev.map((r) => ({ ...r, subCategory: '', placeCategory: '' }))
                  )
                }}
              >
                <option value="" disabled>Select an option</option>
                {EXPENSE_CATEGORIES.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="ecr-field">
              <span className="field-label">Employee Name</span>
              <div className="readonly-field">{employeeName ?? employeeId ?? '—'}</div>
            </div>
            <div className="ecr-field">
              <span className="field-label">Status</span>
              <div className="readonly-field">Initiate</div>
            </div>
          </div>
        </div>
      </div>

      {/* Expense Detail Table */}
      {category && (
        <div className="g-card detail-enter">
          <div className="g-card-head">
            <span className="g-card-label">Expense Detail</span>
            <button className="pill-btn pill-btn-mint" onClick={addRow}>+ Add Row</button>
          </div>

          <div className="d-table-wrap">
            <table className="d-table">
              <thead>
                <tr>
                  <th className="d-th" style={{ width: 44 }}>S.No</th>
                  <th className="d-th di-req">Expense Date</th>
                  <th className="d-th di-req">Bill Number</th>
                  <th className="d-th">Category of Place</th>
                  <th className="d-th di-req">Expense Sub Category</th>
                  <th className="d-th">Limit Type</th>
                  <th className="d-th d-th-right">Limit Amount</th>
                  <th className="d-th">Start Date</th>
                  <th className="d-th">End Date</th>
                  <th className="d-th d-th-right">Eligible Amount</th>
                  <th className="d-th di-req d-th-right">Claim Amount</th>
                  <th className="d-th d-th-right">Exceed Amount</th>
                  <th className="d-th di-req">Attach File</th>
                  <th className="d-th" style={{ width: 44 }}></th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row, idx) => (
                  <tr key={row.id} className="d-row">
                    <td className="d-td d-muted ecr-sno">{pageStart + idx + 1}</td>
                    <td className="d-td">
                      <PopoverDateField
                        value={row.expenseDate}
                        onChange={(value) => updateRow(row.id, 'expenseDate', value)}
                      />
                    </td>
                    <td className="d-td">
                      <input type="text" className="ecr-cell-input" placeholder="Bill #" value={row.billNumber} onChange={(e) => updateRow(row.id, 'billNumber', e.target.value)} />
                    </td>
                    <td className="d-td">
                      <select className="ecr-cell-input" value={row.placeCategory} onChange={(e) => updateRow(row.id, 'placeCategory', e.target.value)}>
                        <option value="">Select</option>
                        {placeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </td>
                    <td className="d-td">
                      <select className="ecr-cell-input" value={row.subCategory} disabled={subCatsLoading} onChange={(e) => updateRow(row.id, 'subCategory', e.target.value)}>
                        <option value="">{subCatsLoading ? 'Loading…' : 'Select'}</option>
                        {subCategoryOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </td>
                    <td className="d-td">
                      <input type="text" className="ecr-cell-input" value={row.limitType} onChange={(e) => updateRow(row.id, 'limitType', e.target.value)} />
                    </td>
                    {/* Limit, eligible and exceed amounts are derived from the
                        expense policy, so all three are display-only. */}
                    <td className="d-td d-num">{fmt(row.limitAmount)}</td>
                    <td className="d-td">
                      <PopoverDateField
                        value={row.startDate}
                        onChange={(value) => updateRow(row.id, 'startDate', value)}
                      />
                    </td>
                    <td className="d-td">
                      <PopoverDateField
                        value={row.endDate}
                        onChange={(value) => updateRow(row.id, 'endDate', value)}
                      />
                    </td>
                    <td className="d-td d-num">{fmt(row.eligibleAmount)}</td>
                    <td className="d-td">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        className="ecr-cell-input ecr-right"
                        placeholder="0.00"
                        value={row.claimAmount}
                        onChange={(e) => updateRow(row.id, 'claimAmount', e.target.value)}
                        // A stray wheel scroll over a focused number input
                        // silently changes the amount — block it.
                        onWheel={(e) => e.currentTarget.blur()}
                      />
                    </td>
                    <td className="d-td d-num">{fmt(row.exceedAmount)}</td>
                    <td className="d-td">
                      <FileDropZone onFileSelect={(f) => attachFile(row.id, f)} />
                    </td>
                    <td className="d-td" style={{ textAlign: 'center' }}>
                      <button className="ecr-remove-btn" onClick={() => removeRow(row.id)} disabled={rows.length === 1}>×</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ecr-table-foot">
            {/* Reflects the visible page, not the whole set — the grid is
                paginated at PAGE_SIZE and this read "1-N of N" regardless. */}
            <span className="row-count">
              Rows: {rows.length === 0 ? 0 : pageStart + 1}-
              {pageStart + pageRows.length} of {rows.length}
            </span>
            {totalPages > 1 && (
              <div className="ecr-pagination" role="navigation" aria-label="Expense detail pages">
                <button
                  type="button"
                  className="ecr-page-btn"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={currentPage === 0}
                  aria-label="Previous page"
                >
                  ‹
                </button>
                <span className="ecr-page-info">
                  Page {currentPage + 1} of {totalPages}
                </span>
                <button
                  type="button"
                  className="ecr-page-btn"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={currentPage >= totalPages - 1}
                  aria-label="Next page"
                >
                  ›
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {submitError && (
        <p className="ecr-submit-msg ecr-submit-msg--error" role="alert">
          {submitError.message}
          {submitError.raw.length > 0 && (
            <span className="ecr-submit-fields">
              {submitError.raw
                .map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`)
                .join(' · ')}
            </span>
          )}
        </p>
      )}
      {submitted && (
        <p className="ecr-submit-msg ecr-submit-msg--ok" role="status">
          <AppIcon name="check" size={14} /> Claim submitted — {submitted}
        </p>
      )}

      {/* In the page flow, right-aligned at the end of the form; the page's
          bottom clearance lets it scroll clear of the assistant bubble. */}
      {/* A standard secondary button, not a pill: this row held the only
          chip-sized secondary button in the app. See .form-actions. */}
      <div className="form-actions">
        {category && (
          <button
            type="button"
            className="form-btn form-btn-secondary"
            onClick={handleReset}
            disabled={submitting}
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          className="cta-btn"
          disabled={!category || submitting}
          onClick={handleSubmit}
        >
          {submitting ? 'Submitting…' : 'Submit'}
        </button>
      </div>
    </div>
  )
}
