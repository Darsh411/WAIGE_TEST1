import { useState } from 'react'
import { z } from 'zod'
import { PageHead } from '../../components/reports'
import AppIcon from '../../components/AppIcon'
import { useEmployee } from '../../context/employee-context'
import { useLookup } from '../../hooks/useLookup'
import {
  FORMS,
  formsService,
  headerRow,
  toSubmitError,
} from '../../services/forms.service'
import type { FormSubmitError } from '../../types/forms'
import {
  FormInput,
  FormSelect,
  FormTextarea,
  PopoverDateField,
} from '../../components/form'
import './ShiftChangeRequest.css'

const shiftSchema = z
  .object({
    fromDate: z.string().trim().min(1, 'From Date is required'),
    toDate: z.string().trim().min(1, 'To Date is required'),
    newShiftCode: z.string().trim().min(1, 'Please select a new shift code'),
  })
  .refine((d) => !d.fromDate || !d.toDate || d.toDate >= d.fromDate, {
    message: 'To Date must be on or after From Date',
    path: ['toDate'],
  })

type ShiftErrors = Partial<
  Record<'fromDate' | 'toDate' | 'newShiftCode' | 'remarks', string>
>

// Fallback shift codes, used only when /v1/lookup cannot answer. Which shifts
// run depends on the date, so this static list is a floor, not the truth — the
// lookup below is what the server will actually accept.
//
// The value IS the code: `/execute` matches on this exact string, so it is
// submitted verbatim rather than mapped from a friendlier key.
const SHIFT_CODES = [
  { value: 'WeekOff', label: 'WeekOff' },
  { value: 'FIRSTSHIFT:06:00-15:00', label: 'FIRSTSHIFT: 06:00 – 15:00' },
  { value: 'NightShift:22:30-06:30', label: 'NightShift: 22:30 – 06:30' },
]

/** ISO date → DD/MM/YYYY for read-only display. */
const displayDate = (iso: string): string => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const initialForm = () => ({
  documentDate: todayISO(),
  fromDate: '',
  toDate: '',
  newShiftCode: '',
  remarks: '',
})

export default function ShiftChangeRequest() {
  const { employeeId, employeeName } = useEmployee()
  const [form, setForm] = useState(initialForm)
  const [errors, setErrors] = useState<ShiftErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<FormSubmitError | null>(null)
  const [submitted, setSubmitted] = useState<string | null>(null)

  /* POST /v1/lookup, struct `esssh`, field `shift_code`. Which shifts are
   * offered depends on the day being changed, so the list is fetched for the
   * From Date rather than hardcoded. */
  const {
    options: shiftCodes,
    loading: shiftsLoading,
    live: shiftsLive,
  } = useLookup(
    FORMS.shiftChange,
    'shift_code',
    { shift_date: form.fromDate },
    SHIFT_CODES
  )

  /* A code picked before the date moved may no longer run on the new one.
   * It is dropped here during render rather than cleared from state in an
   * effect, so there is no cascading re-render and no frame where the select
   * still shows a code the server would reject. Only the API's list can
   * invalidate a choice — the static fallback is not authoritative. */
  const shiftCode =
    shiftsLive && form.newShiftCode &&
    !shiftCodes.some((o) => o.value === form.newShiftCode)
      ? ''
      : form.newShiftCode

  const set = (key: keyof ReturnType<typeof initialForm>) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) =>
      e[key as keyof ShiftErrors] ? { ...e, [key]: undefined } : e
    )
  }

  const reset = () => {
    setForm(initialForm())
    setErrors({})
    setSubmitError(null)
    setSubmitted(null)
  }

  // POST /v1/execute, struct `esssh`. The API names the fields shift_date /
  // shift_date_to / shift_code / remarks and expects them as dc1.row1.
  const handleSubmit = async () => {
    // shiftCode, not form.newShiftCode: a code the lookup has since withdrawn
    // must fail validation here rather than reach /execute.
    const result = shiftSchema.safeParse({ ...form, newShiftCode: shiftCode })
    if (!result.success) {
      const fieldErrors: ShiftErrors = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof ShiftErrors
        if (!fieldErrors[key]) fieldErrors[key] = issue.message
      }
      setErrors(fieldErrors)
      return
    }

    setErrors({})
    setSubmitError(null)
    setSubmitted(null)
    setSubmitting(true)

    try {
      const res = await formsService.execute(
        FORMS.shiftChange,
        headerRow({
          shift_date: form.fromDate,
          shift_date_to: form.toDate,
          shift_code: shiftCode,
          remarks: form.remarks,
        })
      )
      setSubmitted(res.docno ?? (res.id != null ? String(res.id) : 'Submitted'))
      setForm(initialForm())
    } catch (err) {
      // Field-level messages land under their own inputs; anything the API
      // could not attribute shows above the actions.
      const failure = toSubmitError(err)
      setSubmitError(failure)
      setErrors({
        fromDate: failure.fields.shift_date,
        toDate: failure.fields.shift_date_to,
        newShiftCode: failure.fields.shift_code,
        remarks: failure.fields.remarks,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="myreq-page">
      <PageHead title="Shift Change Request" />

      <section className="myreq-form-card">
        <div className="myreq-grid-4">
          <FormInput label="Employee Id" value={employeeId ?? ''} readOnly required />
          <FormInput label="Employee Name" value={employeeName ?? ''} readOnly />
          <FormInput label="Document ID" value="Auto" readOnly />
          {/* Stamped by the system on submission — shown, never edited. */}
          <FormInput
            label="Document Date"
            value={displayDate(form.documentDate)}
            readOnly
          />

          <PopoverDateField
            label="From Date"
            value={form.fromDate}
            required
            error={errors.fromDate}
            onChange={set('fromDate')}
          />
          <PopoverDateField
            label="To Date"
            value={form.toDate}
            required
            error={errors.toDate}
            onChange={set('toDate')}
          />
          <FormSelect
            label="New Shift Code"
            value={shiftCode}
            options={shiftCodes}
            placeholder={
              shiftsLoading ? 'Loading shifts…' : 'Select an option'
            }
            disabled={shiftsLoading}
            required
            error={errors.newShiftCode}
            onChange={set('newShiftCode')}
          />
          <div />

          <div className="myreq-field-full">
            <FormTextarea
              label="Remarks"
              value={form.remarks}
              rows={2}
              onChange={set('remarks')}
            />
          </div>
        </div>

        {submitError && (
          <p className="myreq-submit-msg myreq-submit-msg--error" role="alert">
            {submitError.message}
          </p>
        )}
        {submitted && (
          <p className="myreq-submit-msg myreq-submit-msg--ok" role="status">
            <AppIcon name="check" size={14} /> Request submitted — {submitted}
          </p>
        )}

        <div className="form-actions">
          <button
            type="button"
            className="form-btn form-btn-secondary"
            onClick={reset}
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
      </section>
    </div>
  )
}
