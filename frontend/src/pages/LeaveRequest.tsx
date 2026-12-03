import { useState } from 'react'
import { z } from 'zod'
import {
  FormInput,
  FormSelect,
  FormDateField,
  FormToggle,
} from '../components/form'
import { useEmployee } from '../context/employee-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import FileDropZone from '../components/FileDropZone'
import { FORMS, formsService, toSubmitError } from '../services/forms.service'
import type { FormSubmitError } from '../types/forms'
import type { LeaveBalanceItem, OffDayItem } from '../types/employee'
import './LeaveRequest.css'
import PageLoader from '../components/PageLoader'

/* ─── Validation ─── */

const leaveSchema = z.object({
  leaveType: z.string().min(1, 'Leave type is required'),
  fromDate: z.string().min(1, 'From date is required'),
  fromSession: z.string().min(1, 'From session is required'),
  toDate: z.string().min(1, 'To date is required'),
  toSession: z.string().min(1, 'To session is required'),
  reason: z.string().trim().min(1, 'Reason is required'),
})

type LeaveErrors = Partial<
  Record<
    | 'leaveType'
    | 'fromDate'
    | 'fromSession'
    | 'toDate'
    | 'toSession'
    | 'reason'
    | 'days',
    string
  >
>

/* ─── Options ─── */

/* `apiLabel` is what /execute stores — the full name the payroll system uses,
   e.g. 'CASUAL LEAVES (CL)'. `label` is what the picker shows. */
const LEAVE_TYPES = [
  { value: 'CL', label: 'Casual Leave', apiLabel: 'CASUAL LEAVES (CL)' },
  { value: 'SL', label: 'Sick Leave', apiLabel: 'SICK LEAVES (SL)' },
  { value: 'EL', label: 'Earned Leave', apiLabel: 'EARNED LEAVES (EL)' },
]

/** The API takes the session's label, not our short code. */
const sessionLabel = (v: string) =>
  SESSION_OPTIONS.find((o) => o.value === v)?.label ?? v

/** Likewise the leave type: 'CASUAL LEAVES (CL)', not 'CL'. */
const leaveTypeLabel = (v: string) =>
  LEAVE_TYPES.find((o) => o.value === v)?.apiLabel ?? v

const SESSION_OPTIONS = [
  { value: 'full', label: 'Full Day' },
  { value: 'first', label: 'First Half' },
  { value: 'second', label: 'Second Half' },
]

/** ISO date (yyyy-mm-dd) for the leave-balance "as on" query param. */
const toIsoDate = (d: Date) => d.toISOString().slice(0, 10)

/* The balance rows name leaves as the payroll system does ('CASUAL LEAVES
   (CL)'), so the row for a picked type is found by its bracketed code rather
   than by matching the description text. */
const balanceFor = (rows: LeaveBalanceItem[], leaveType: string) =>
  rows.find((r) => new RegExp(`\\(${leaveType}\\)`, 'i').test(r.leavedesc_actual)) ?? null

export default function LeaveRequest() {
  const {
    employeeId,
    employeeMainId,
    branchId,
    loading: contextLoading,
  } = useEmployee()
  const [form, setForm] = useState({
    empCode: 'VAGPG3001',
    empName: 'Mahesh',
    requestDate: toIsoDate(new Date()),
    leaveType: '',
    fromDate: '',
    toDate: '',
    fromSession: '',
    toSession: '',
    enableSplit: false,
    reason: '',
  })
  const [errors, setErrors] = useState<LeaveErrors>({})
  const [attachment, setAttachment] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<FormSubmitError | null>(null)
  const [submitted, setSubmitted] = useState<string | null>(null)

  /* Leave Balances — GET /v1/employees/leave-balance. The server rejects a
     request whose days exceed the opening balance ("Applied leave is more
     than Opening Leave"), so the real figure is fetched and checked here
     rather than guessed; a hardcoded balance only hides the rejection until
     after submit. */
  const asOn = toIsoDate(new Date())
  const { data: balanceData, loading: balancesLoading } = useApiResource<
    LeaveBalanceItem[]
  >(
    () =>
      employeeService.leaveBalance({
        char_employeeid: employeeId as string,
        reqdate_asondate: asOn,
      }),
    [employeeId, asOn],
    Boolean(employeeId)
  )

  const balanceRow = form.leaveType
    ? balanceFor(balanceData ?? [], form.leaveType)
    : null
  const balanceLeave = balanceRow ? balanceRow.lv_opening.toFixed(2) : ''

  // Off Days — GET /v1/employees/off-days.
  // Holidays inside the selected leave range are excluded from the day count so
  // the employee is not charged leave for them.
  const rangeReady = Boolean(
    form.fromDate &&
      form.toDate &&
      form.toDate >= form.fromDate &&
      employeeMainId !== null &&
      branchId !== null
  )

  const { data: offDayData, loading: offDaysLoading } = useApiResource<OffDayItem[]>(
    () =>
      employeeService.offDays({
        leave_from_date: form.fromDate,
        leave_to_date: form.toDate,
        num_employeemainid: employeeMainId as number,
        num_branchid: branchId as number,
      }),
    [form.fromDate, form.toDate, employeeMainId, branchId],
    rangeReady
  )

  const offDays = rangeReady ? offDayData ?? [] : []

  const calendarDays =
    form.fromDate && form.toDate
      ? Math.max(
          1,
          (new Date(form.toDate).getTime() - new Date(form.fromDate).getTime()) /
            86400000 +
            1
        )
      : 0

  const days = calendarDays
    ? Math.max(0, calendarDays - offDays.length).toFixed(2)
    : ''

  /* The day count is derived from the leave type and the date range, so a
     balance/duplicate error on it is stale as soon as any of those change —
     it is cleared alongside the field's own error. */
  const DAYS_INPUTS = ['leaveType', 'fromDate', 'toDate']

  const update = (key: string, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (typeof value !== 'string') return
    const clearDays = DAYS_INPUTS.includes(key) && errors.days
    if (errors[key as keyof LeaveErrors] || clearDays) {
      setErrors((e) => ({
        ...e,
        [key]: undefined,
        ...(clearDays ? { days: undefined } : {}),
      }))
    }
  }

  /* POST /v1/execute, struct `lvrqe`.
   *
   * dc1 carries the request; dc2 carries the optional attachment. dc2 is sent
   * even with no file — the API expects the container, with empty strings for
   * the cells — and the file itself travels as a multipart part named for its
   * cell (`dc2.row1.AxpFile_leaveattach`). */
  const handleSubmit = async () => {
    const result = leaveSchema.safeParse(form)
    if (!result.success) {
      const fieldErrors: LeaveErrors = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof LeaveErrors
        if (!fieldErrors[key]) fieldErrors[key] = issue.message
      }
      setErrors(fieldErrors)
      return
    }

    /* Guard the same rule the server enforces on `noofdays`, so the request
       is caught here instead of coming back as a failed submit. Only checked
       once the balance has actually loaded — an absent row must not block a
       request the server would have allowed. */
    const requestedDays = Number(days)
    if (balanceRow && requestedDays > balanceRow.lv_opening) {
      setErrors({
        days: `Only ${balanceRow.lv_opening.toFixed(2)} day(s) available — this request is ${requestedDays.toFixed(2)}.`,
      })
      return
    }

    setErrors({})
    setSubmitError(null)
    setSubmitted(null)
    setSubmitting(true)

    const params = {
      dc1: {
        row1: {
          leave_type: leaveTypeLabel(form.leaveType),
          leave_from: form.fromDate,
          from_session: sessionLabel(form.fromSession),
          leave_to: form.toDate,
          to_session: sessionLabel(form.toSession),
          // Off days are already excluded from `days`; the server validates
          // this against the opening balance.
          noofdays: days,
          // 'F' = not split. The split grid is not built yet, so the toggle
          // only reports which mode the request is in.
          date_split_up: form.enableSplit ? 'T' : 'F',
          tbl_split_leave: '',
          reason: form.reason.trim(),
        },
      },
      dc2: {
        row1: { doctype: '', AxpFile_leaveattach: attachment?.name ?? '' },
      },
    }

    try {
      const res = attachment
        ? await formsService.executeWithFiles(FORMS.leaveRequest, params, {
            'dc2.row1.AxpFile_leaveattach': attachment,
          })
        : await formsService.execute(FORMS.leaveRequest, params)

      setSubmitted(res.docno ?? (res.id != null ? String(res.id) : 'Submitted'))
      handleNew()
    } catch (err) {
      // Field-level messages land under their own inputs; anything the API
      // could not attribute shows above the actions.
      const failure = toSubmitError(err)
      setSubmitError(failure)
      setErrors({
        leaveType: failure.fields.leave_type,
        // A duplicate-range rejection (`date_dub_chk`) is about the dates, so
        // it is shown on the range rather than left only in the banner.
        fromDate: failure.fields.leave_from ?? failure.fields.date_dub_chk,
        fromSession: failure.fields.from_session,
        toDate: failure.fields.leave_to,
        toSession: failure.fields.to_session,
        reason: failure.fields.reason,
        days: failure.fields.noofdays,
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleNew = () => {
    setErrors({})
    setForm((f) => ({
      ...f,
      leaveType: '',
      fromDate: '',
      toDate: '',
      fromSession: '',
      toSession: '',
      enableSplit: false,
      reason: '',
    }))
    setAttachment(null)
  }

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || offDaysLoading) return <PageLoader />

  return (
    <div className="leave-request">
      <div className="view-head">
        <h1 className="view-title">Leave Request</h1>
      </div>

      <div className="lr-card">
        <div className="lr-card-head">
          <span className="glass-card-label">Make — Leave Request</span>
        </div>

        <div className="lr-card-body">
          {/* Two fields per row across the whole form for a compact, easy-to-scan
              layout. Request Date + Leave Type first, then paired From/To,
              then Balance + Days. */}
          <div className="lr-row lr-cols-2">
            <FormDateField
              label="Request Date"
              value={form.requestDate}
              disabled
            />
            <FormSelect
              label="Select Leave Type"
              value={form.leaveType}
              options={LEAVE_TYPES}
              placeholder="Select an option"
              required
              error={errors.leaveType}
              onChange={(v) => update('leaveType', v)}
            />
          </div>

          <div className="lr-row lr-cols-2">
            <FormDateField
              label="Leave From Date"
              value={form.fromDate}
              required
              error={errors.fromDate}
              onChange={(v) => update('fromDate', v)}
            />
            <FormSelect
              label="From Session"
              value={form.fromSession}
              options={SESSION_OPTIONS}
              placeholder="Select an option"
              required
              error={errors.fromSession}
              onChange={(v) => update('fromSession', v)}
            />
          </div>

          <div className="lr-row lr-cols-2">
            <FormDateField
              label="Leave To Date"
              value={form.toDate}
              required
              error={errors.toDate}
              onChange={(v) => update('toDate', v)}
            />
            <FormSelect
              label="To Session"
              value={form.toSession}
              options={SESSION_OPTIONS}
              placeholder="Select an option"
              required
              error={errors.toSession}
              onChange={(v) => update('toSession', v)}
            />
          </div>

          <div className="lr-row lr-cols-2">
            <FormInput
              label="Balance Leaves"
              value={balancesLoading ? '…' : balanceLeave}
              readOnly
            />
            <FormInput
              label="No. of Days"
              value={offDaysLoading ? '…' : days}
              error={errors.days}
              readOnly
            />
          </div>

          <div className="lr-row lr-cols-2">
            <FormToggle
              label="Enable Split"
              checked={form.enableSplit}
              onChange={(v) => update('enableSplit', v)}
            />
          </div>

          <div className="lr-row">
            <FormInput
              label="Reason"
              value={form.reason}
              placeholder="Why this leave is being requested"
              required
              error={errors.reason}
              onChange={(v) => update('reason', v)}
            />
          </div>

          {/* Optional supporting document, e.g. a medical certificate. */}
          <div className="lr-row">
            <span className="field-label">Attachment</span>
            <FileDropZone onFileSelect={setAttachment} />
          </div>

          {/* Submission feedback from POST /v1/execute. */}
          {submitError && (
            <p className="lr-submit-msg lr-submit-msg--error" role="alert">
              {submitError.message}
              {submitError.raw.length > 0 && (
                <span className="lr-submit-fields">
                  {submitError.raw
                    .map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`)
                    .join(' · ')}
                </span>
              )}
            </p>
          )}
          {submitted && (
            <p className="lr-submit-msg lr-submit-msg--ok" role="status">
              Leave request submitted — {submitted}
            </p>
          )}

          {/* Secondary first, Submit last — see .form-actions. */}
          <div className="form-actions">
            <button
              type="button"
              className="form-btn form-btn-secondary"
              onClick={handleNew}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="cta-btn"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting ? 'Submitting…' : 'Submit'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
