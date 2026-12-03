import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  PopoverDateField,
  PopoverTimeField,
  FormTextarea,
} from './form'
import { FORMS, formsService, headerRow, toSubmitError } from '../services/forms.service'
import './RegularizationForm.css'

const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** PopoverTimeField emits 24-hour 'HH:MM'; the API wants 12-hour 'H:MM AM/PM'. */
const to12Hour = (hhmm: string) => {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return hhmm
  const h = Number(m[1])
  const mer = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m[2]} ${mer}`
}

const regSchema = z
  .object({
    fromDate: z.string().min(1, 'From Date is required'),
    toDate: z.string().min(1, 'To Date is required'),
    inTime: z.string().min(1, 'In Time is required'),
    outTime: z.string().min(1, 'Out Time is required'),
    remarks: z
      .string()
      .trim()
      .min(1, 'Remarks are required')
      .max(500, 'Remarks are too long'),
  })
  .refine((v) => v.toDate >= v.fromDate, {
    path: ['toDate'],
    message: 'To Date must be on or after From Date',
  })
  .refine((v) => v.outTime > v.inTime, {
    path: ['outTime'],
    message: 'Out Time must be after In Time',
  })

export type RegularizationValues = z.infer<typeof regSchema>

const buildDefaults = (
  overrides?: Partial<RegularizationValues>
): RegularizationValues => ({
  fromDate: todayISO(),
  toDate: '',
  inTime: '',
  outTime: '',
  remarks: '',
  ...overrides,
})

interface RegularizationFormProps {
  /** Render Submit / New actions inside an external footer (e.g., a modal). */
  renderActions?: (actions: {
    submit: () => void
    reset: () => void
    isSubmitting: boolean
  }) => ReactNode
  defaults?: Partial<RegularizationValues>
  onSubmit?: (values: RegularizationValues) => void
}

export default function RegularizationForm({
  renderActions,
  defaults,
  onSubmit,
}: RegularizationFormProps) {
  const [confirm, setConfirm] = useState('')
  const [failure, setFailure] = useState<string | null>(null)
  const {
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RegularizationValues>({
    resolver: zodResolver(regSchema),
    defaultValues: buildDefaults(defaults),
  })

  const values = watch()

  /* POST /v1/execute, struct `sdreg`. One header row, no grid. The picker
     works in 24-hour 'HH:MM'; the API validates 12-hour 'H:MM AM/PM', so
     times are converted on the way out. */
  const submit = handleSubmit(async (data) => {
    setConfirm('')
    setFailure(null)
    try {
      const res = await formsService.execute(
        FORMS.attendanceRegularization,
        headerRow({
          attendance_date: data.fromDate,
          attendance_date_to: data.toDate,
          intime: to12Hour(data.inTime),
          outtime: to12Hour(data.outTime),
          remarks: data.remarks.trim(),
        })
      )
      const ref = res.docno ?? (res.id != null ? String(res.id) : null)
      setConfirm(
        ref
          ? `Regularization submitted — ${ref}`
          : 'Regularization submitted — pending approval.'
      )
      onSubmit?.(data)
      reset(buildDefaults(defaults))
    } catch (err) {
      setFailure(toSubmitError(err).message)
    }
  })

  const handleReset = () => {
    reset(buildDefaults(defaults))
    setConfirm('')
  }

  return (
    <form className="reg-form" onSubmit={submit} noValidate>
      <div className="reg-form-body">
        <div className="reg-row reg-cols-2">
          <PopoverDateField
            label="From Date"
            value={values.fromDate}
            required
            invalid={!!errors.fromDate}
            onChange={(v) => setValue('fromDate', v, { shouldValidate: true })}
          />
          <PopoverDateField
            label="To Date"
            value={values.toDate}
            required
            invalid={!!errors.toDate}
            onChange={(v) => setValue('toDate', v, { shouldValidate: true })}
          />
        </div>
        {(errors.fromDate || errors.toDate) && (
          <div className="reg-error" role="alert">
            {errors.fromDate?.message || errors.toDate?.message}
          </div>
        )}

        <div className="reg-row reg-cols-2">
          <PopoverTimeField
            label="In Time"
            value={values.inTime}
            placeholder="HH:MM AM/PM"
            required
            invalid={!!errors.inTime}
            onChange={(v) => setValue('inTime', v, { shouldValidate: true })}
          />
          <PopoverTimeField
            label="Out Time"
            value={values.outTime}
            placeholder="HH:MM AM/PM"
            required
            invalid={!!errors.outTime}
            onChange={(v) => setValue('outTime', v, { shouldValidate: true })}
          />
        </div>
        {(errors.inTime || errors.outTime) && (
          <div className="reg-error" role="alert">
            {errors.inTime?.message || errors.outTime?.message}
          </div>
        )}

        <FormTextarea
          label="Remarks"
          value={values.remarks}
          placeholder="Reason for regularization"
          rows={3}
          required
          invalid={!!errors.remarks}
          onChange={(v) => setValue('remarks', v, { shouldValidate: true })}
        />
        {errors.remarks && (
          <div className="reg-error" role="alert">
            {errors.remarks.message}
          </div>
        )}

        {confirm && <div className="reg-confirm">{confirm}</div>}
        {failure && (
          <div className="reg-confirm reg-confirm--error" role="alert">
            {failure}
          </div>
        )}
      </div>

      {renderActions ? (
        renderActions({ submit, reset: handleReset, isSubmitting })
      ) : (
        // Standard action row: secondary first, Submit last — see .form-actions.
        <div className="form-actions">
          <button
            type="button"
            className="form-btn form-btn-secondary"
            onClick={handleReset}
          >
            Cancel
          </button>
          <button type="submit" className="cta-btn" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting…' : 'Submit'}
          </button>
        </div>
      )}
    </form>
  )
}
