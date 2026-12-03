import { useState } from 'react'
import { UPLOAD_ACCEPT, validateUpload } from '../../utils/uploads'
import { z } from 'zod'
import { PageHead } from '../../components/reports'
import { FormInput, FormSelect } from '../../components/form'
import AppIcon from '../../components/AppIcon'
import './RequestMasterChanges.css'

const EMPLOYEE_ID = 'VAGPG3001'

const masterChangeSchema = z.object({
  employeeId: z.string().trim().min(1, 'Employee Id is required'),
  changeType: z.string().trim().min(1, 'Please select a master changes type'),
})

type MasterChangeErrors = Partial<Record<'employeeId' | 'changeType', string>>

const CHANGE_TYPES = [
  { value: 'bank', label: 'Bank Account Details Change Request' },
  { value: 'department', label: 'Department' },
  { value: 'designation', label: 'Designation' },
  { value: 'grade', label: 'Grade' },
  { value: 'marital', label: 'Marital Status' },
  { value: 'name', label: 'Name Change Request' },
]

const MODE_OF_PAY = [
  { value: 'bank', label: 'Bank' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
]
const BANKS = [
  { value: 'boi', label: 'BANK OF INDIA' },
  { value: 'hdfc', label: 'HDFC BANK' },
  { value: 'icici', label: 'ICICI BANK' },
  { value: 'sbi', label: 'STATE BANK OF INDIA' },
]
const DEPARTMENTS = [
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'hr', label: 'HR Department' },
  { value: 'finance', label: 'Finance' },
]
const DESIGNATIONS = [
  { value: 'associate', label: 'Associate' },
  { value: 'senior', label: 'Senior Associate' },
  { value: 'lead', label: 'Team Lead' },
  { value: 'manager', label: 'Manager' },
]
const GRADES = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
  { value: 'c', label: 'C' },
  { value: 'd', label: 'D' },
]
const MARITAL = [
  { value: 'single', label: 'Single' },
  { value: 'married', label: 'Married' },
  { value: 'divorced', label: 'Divorced' },
]

function UploadFile() {
  const [file, setFile] = useState<File | null>(null)
  const [rejected, setRejected] = useState<string | null>(null)
  return (
    <div className="form-field rmc-field-full">
      <label className="form-label">Upload File</label>
      {file ? (
        <div className="rmc-file-attached">
          <span className="rmc-file-name"><AppIcon name="paperclip" size={12} /> {file.name}</span>
          <button
            type="button"
            className="rmc-file-remove"
            onClick={() => setFile(null)}
            aria-label="Remove file"
          >
            ×
          </button>
        </div>
      ) : (
        <label className="rmc-dropzone">
          <input
            type="file"
            accept={UPLOAD_ACCEPT}
            className="rmc-dropzone-input"
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null
              // accept only filters the picker, so re-check the choice here.
              const problem = picked ? validateUpload(picked) : null
              if (problem) {
                setRejected(problem.message)
                e.target.value = ''
                return
              }
              setRejected(null)
              setFile(picked)
            }}
          />
          <span className="rmc-dropzone-text"><AppIcon name="paperclip" size={12} /> Upload</span>
        </label>
      )}
      {rejected && <span className="form-error">{rejected}</span>}
    </div>
  )
}

function SubForm({ type }: { type: string }) {
  const label = CHANGE_TYPES.find((t) => t.value === type)?.label ?? ''

  return (
    <div className="rmc-subform">
      <div className="rmc-subform-tab">{label}</div>

      <div className="rmc-grid-2">
        {type === 'bank' && (
          <>
            <UploadFile />
            <FormInput label="Existing Mode Of Pay" value="Bank" readOnly />
            <FormSelect label="Change Mode Of Pay" options={MODE_OF_PAY} placeholder="Select an option" />
            <FormInput label="Existing Bank Name" value="BANK OF INDIA" readOnly />
            <FormSelect label="Change Bank Name" options={BANKS} placeholder="Select an option" />
            <FormInput label="Existing Bank Account Number" value="321314781136" readOnly />
            <FormInput label="Change Bank Account Number" />
            <FormInput label="Existing Swift/IFSC Code" value="IFSC0111136" readOnly />
            <FormInput label="Change Swift/IFSC Code" />
            <FormInput label="Existing Name as per bank" value="Mahesh" readOnly />
            <FormInput label="Change Name As Per Bank" />
          </>
        )}

        {type === 'department' && (
          <>
            <FormInput label="Existing Department" value="Marketing" readOnly />
            <FormSelect label="Change Department" options={DEPARTMENTS} placeholder="Select an option" />
          </>
        )}

        {type === 'designation' && (
          <>
            <FormInput label="Existing Designation" value="Associate" readOnly />
            <FormSelect label="Change Designation" options={DESIGNATIONS} placeholder="Select an option" />
          </>
        )}

        {type === 'grade' && (
          <>
            <FormInput label="Existing Grade" value="A" readOnly />
            <FormSelect label="Change Grade" options={GRADES} placeholder="Select an option" />
          </>
        )}

        {type === 'marital' && (
          <>
            <UploadFile />
            <FormInput label="Existing Marital Status" value="Single" readOnly />
            <FormSelect label="Change Marital Status" options={MARITAL} placeholder="Select an option" />
          </>
        )}

        {type === 'name' && (
          <>
            <FormInput label="Existing First Name" value="Mahesh" readOnly />
            <FormInput label="Change First Name" />
            <FormInput label="Existing Middle Name" readOnly />
            <FormInput label="Change Middle Name" />
            <FormInput label="Existing Last Name" readOnly />
            <FormInput label="Change Last Name" />
          </>
        )}
      </div>
    </div>
  )
}

export default function RequestMasterChanges() {
  const [changeType, setChangeType] = useState('')
  const [errors, setErrors] = useState<MasterChangeErrors>({})

  const reset = () => {
    setChangeType('')
    setErrors({})
  }

  const onTypeChange = (value: string) => {
    setChangeType(value)
    setErrors((e) => (e.changeType ? { ...e, changeType: undefined } : e))
  }

  const handleSubmit = () => {
    const result = masterChangeSchema.safeParse({
      employeeId: EMPLOYEE_ID,
      changeType,
    })
    if (!result.success) {
      const fieldErrors: MasterChangeErrors = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof MasterChangeErrors
        if (!fieldErrors[key]) fieldErrors[key] = issue.message
      }
      setErrors(fieldErrors)
      return
    }
    setErrors({})
    reset()
  }

  return (
    <div className="myreq-page">
      <PageHead title="Request Master Changes" />

      <section className="rmc-form-card">
        <div className="rmc-grid-2">
          <FormInput
            label="Employee Id"
            value={EMPLOYEE_ID}
            readOnly
            required
            error={errors.employeeId}
          />
          <FormInput label="Employee Name" value="Mahesh" readOnly />
        </div>

        <FormSelect
          label="Master Changes Type"
          value={changeType}
          options={CHANGE_TYPES}
          placeholder="Select an option"
          required
          error={errors.changeType}
          onChange={onTypeChange}
        />

        {changeType && <SubForm type={changeType} />}

        <div className="form-actions">
          <button type="button" className="form-btn form-btn-secondary" onClick={reset}>
            Cancel
          </button>
          {/* No ✓ icon — see the note in ClaimRequestForm. */}
          <button type="button" className="cta-btn" onClick={handleSubmit}>
            Submit
          </button>
        </div>
      </section>
    </div>
  )
}
