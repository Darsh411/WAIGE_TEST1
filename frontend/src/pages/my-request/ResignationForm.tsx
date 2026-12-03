import { useState } from 'react'
import { FormInput, FormSelect, PopoverDateField } from '../../components/form'
import './ApplyResignation.css'

const REASONS = [
  { value: 'medical', label: 'Medical Issue' },
  { value: 'opportunity', label: 'Better Opportunity' },
  { value: 'relocation', label: 'Relocation' },
  { value: 'personal', label: 'Personal Reasons' },
  { value: 'studies', label: 'Higher Studies' },
]

const PAY_PERIODS = [
  { value: '2026-06', label: 'June 2026' },
  { value: '2026-07', label: 'July 2026' },
  { value: '2026-08', label: 'August 2026' },
]

const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface ResignationEmployee {
  employeeCode: string
  employeeName: string
  department: string
  designation: string
  dateOfJoin: string
}

interface ResignationFormProps {
  employee: ResignationEmployee
  onSubmit?: () => void
}

export default function ResignationForm({ employee, onSubmit }: ResignationFormProps) {
  const today = todayISO()
  const initialForm = {
    referenceNo: 'Auto',
    officialEmail: '',
    dateOfResignation: today,
    desirableLwd: '',
    lwdNotice: today,
    reasonEmployee: 'medical',
    remarksEmployee: '',
    resignationPayperiod: '2026-06',
  }
  const [form, setForm] = useState(initialForm)

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }))

  return (
    <section className="resign-form-card">
      <div className="resign-grid">
        <FormSelect
          label="Employee Code"
          value={employee.employeeCode}
          options={[{ value: employee.employeeCode, label: employee.employeeCode }]}
          disabled
        />
        <FormInput label="Employee Name" value={employee.employeeName} readOnly />
        <FormInput label="Reference No" value={form.referenceNo} readOnly />

        <FormInput label="Department" value={employee.department} readOnly />
        <FormInput label="Designation" value={employee.designation} readOnly />
        <FormInput
          label="Official Email"
          value={form.officialEmail}
          onChange={set('officialEmail')}
        />

        <PopoverDateField label="Date of Join" value={employee.dateOfJoin} disabled />
        <PopoverDateField
          label="Date of Resignation"
          value={form.dateOfResignation}
          onChange={set('dateOfResignation')}
        />
        <PopoverDateField
          label="Desirable LWD"
          value={form.desirableLwd}
          required
          invalid={!form.desirableLwd}
          onChange={set('desirableLwd')}
        />
        <PopoverDateField label="LWD [As per Notice Period]" value={form.lwdNotice} disabled />

        <FormSelect
          label="Reason for Resignation [Employee]"
          value={form.reasonEmployee}
          options={REASONS}
          onChange={set('reasonEmployee')}
        />
        <FormInput
          label="Remarks [Employee]"
          value={form.remarksEmployee}
          onChange={set('remarksEmployee')}
        />
      </div>

      <h3 className="resign-section-title">For Office Use Only</h3>

      <div className="resign-grid">
        <PopoverDateField label="Approved LWD" disabled />
        <FormSelect
          label="Reason for Resignation [Approver]"
          options={REASONS}
          placeholder="Select an option"
          disabled
        />
        <FormInput label="Remarks [Approver]" disabled />

        <FormSelect
          label="Resignation Payperiod"
          value={form.resignationPayperiod}
          options={PAY_PERIODS}
          onChange={set('resignationPayperiod')}
        />
      </div>

      {/* Standard action row — see .form-actions. Cancel discards what was
          typed, like the secondary button on every other form. */}
      <div className="form-actions">
        <button
          type="button"
          className="form-btn form-btn-secondary"
          onClick={() => setForm(initialForm)}
        >
          Cancel
        </button>
        <button
          type="button"
          className="cta-btn"
          onClick={onSubmit}
          disabled={!form.desirableLwd}
        >
          Submit
        </button>
      </div>
    </section>
  )
}
