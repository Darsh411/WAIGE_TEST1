import './FormField.css'

interface FormTextareaProps {
  label: string
  value?: string
  placeholder?: string
  rows?: number
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  onChange?: (value: string) => void
}

export default function FormTextarea({
  label,
  value,
  placeholder,
  rows = 3,
  disabled,
  required,
  invalid,
  onChange,
}: FormTextareaProps) {
  return (
    <div className="form-field">
      <label className="form-label">
        {label}
        {required && <span className="form-required" aria-hidden="true">*</span>}
      </label>
      <textarea
        className={`form-control form-textarea${invalid ? ' is-invalid' : ''}`}
        rows={rows}
        value={value ?? ''}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </div>
  )
}
