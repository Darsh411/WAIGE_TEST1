import { useState } from 'react'
import { UPLOAD_ACCEPT, validateUpload } from '../../utils/uploads'
import { z } from 'zod'
import { FormInput, FormSelect, PopoverDateField } from '../../components/form'
import AppIcon from '../../components/AppIcon'
import './ClaimRequestForm.css'

const claimSchema = z.object({
  employeeId: z.string().trim().min(1, 'Employee Id is required'),
  payPeriod: z.string().trim().min(1, 'Payperiod is required'),
  payComponent: z.string().trim().min(1, 'Pay Component is required'),
  claimAmount: z
    .string()
    .trim()
    .min(1, 'Claim Amount is required')
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid amount (up to 2 decimals)')
    .refine((v) => Number(v) > 0, 'Amount must be greater than 0'),
})

type ClaimErrors = Partial<Record<keyof z.infer<typeof claimSchema>, string>>

const EMPLOYEES = [
  { value: 'VAGPG3001', label: 'VAGPG3001 — Mahesh' },
]

const PAY_PERIODS = [
  { value: '2026-06', label: 'June 2026' },
  { value: '2026-05', label: 'May 2026' },
  { value: '2026-04', label: 'April 2026' },
]

const PAY_COMPONENTS = [
  { value: 'medical', label: 'Medical Allowance' },
  { value: 'telephone', label: 'Telephone Allowance' },
  { value: 'fuel', label: 'Fuel Reimbursement' },
]

const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface ClaimRequestFormProps {
  onSubmit?: () => void
  onSave?: () => void
}

export default function ClaimRequestForm({ onSubmit, onSave }: ClaimRequestFormProps) {
  const [form, setForm] = useState({
    employeeId: '',
    employeeName: '',
    claimDate: todayISO(),
    payPeriod: '',
    payComponent: '',
    claimAmount: '',
    notes: '',
  })
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [errors, setErrors] = useState<ClaimErrors>({})

  const set = (key: keyof typeof form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => (e[key as keyof ClaimErrors] ? { ...e, [key]: undefined } : e))
  }

  const handleSubmit = () => {
    const result = claimSchema.safeParse(form)
    if (!result.success) {
      const fieldErrors: ClaimErrors = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof ClaimErrors
        if (!fieldErrors[key]) fieldErrors[key] = issue.message
      }
      setErrors(fieldErrors)
      return
    }
    setErrors({})
    onSubmit?.()
  }

  return (
    <section className="claim-form-card">
      <div className="claim-form-grid">
        <FormSelect
          label="Employee Id"
          value={form.employeeId}
          options={EMPLOYEES}
          placeholder="Select an option"
          required
          error={errors.employeeId}
          onChange={set('employeeId')}
        />
        <FormInput
          label="Employee Name"
          value={form.employeeName}
          onChange={set('employeeName')}
        />
        <PopoverDateField
          label="Claim Date"
          value={form.claimDate}
          onChange={set('claimDate')}
        />

        <FormSelect
          label="Payperiod"
          value={form.payPeriod}
          options={PAY_PERIODS}
          placeholder="Select an option"
          required
          error={errors.payPeriod}
          onChange={set('payPeriod')}
        />
        <FormSelect
          label="Pay Components"
          value={form.payComponent}
          options={PAY_COMPONENTS}
          placeholder="Select an option"
          required
          error={errors.payComponent}
          onChange={set('payComponent')}
        />

        <div className="form-field">
          <label className="form-label">Attach Claim Document</label>
          {file ? (
            <div className="claim-file-attached">
              <span className="claim-file-name"><AppIcon name="paperclip" size={12} /> {file.name}</span>
              <button
                type="button"
                className="claim-file-remove"
                onClick={() => setFile(null)}
                aria-label="Remove file"
              >
                ×
              </button>
            </div>
          ) : (
            <label className="claim-dropzone">
              <input
                type="file"
                accept={UPLOAD_ACCEPT}
                className="claim-dropzone-input"
                onChange={(e) => {
                  const picked = e.target.files?.[0] ?? null
                  // accept only filters the picker, so re-check the choice.
                  const problem = picked ? validateUpload(picked) : null
                  if (problem) {
                    setFileError(problem.message)
                    e.target.value = ''
                    return
                  }
                  setFileError(null)
                  setFile(picked)
                }}
              />
              <span className="claim-dropzone-text">
                <AppIcon name="paperclip" size={12} /> Upload
              </span>
            </label>
          )}
          {fileError && <span className="form-error">{fileError}</span>}
        </div>

        <FormInput
          label="Claim Amount"
          value={form.claimAmount}
          placeholder="0.00"
          required
          error={errors.claimAmount}
          onChange={set('claimAmount')}
        />
        <div className="form-field claim-field-wide">
          <label className="form-label">Notes</label>
          <input
            className="form-control"
            type="text"
            value={form.notes}
            placeholder="Add a note for this claim…"
            onChange={(e) => set('notes')(e.target.value)}
          />
        </div>
      </div>

      {/* No ✓ icons: the same actions carry none on every other form, and a
          tick on both Save and Submit said nothing that distinguished them. */}
      <div className="form-actions">
        <button
          type="button"
          className="form-btn form-btn-secondary"
          onClick={onSave}
        >
          Save
        </button>
        <button type="button" className="cta-btn" onClick={handleSubmit}>
          Submit
        </button>
      </div>
    </section>
  )
}
