import './FormField.css'

interface FormTimeFieldProps {
  label: string
  value?: string
  placeholder?: string
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  onChange?: (value: string) => void
}

export default function FormTimeField({
  label,
  value,
  placeholder,
  disabled,
  required,
  invalid,
  onChange,
}: FormTimeFieldProps) {
  return (
    <div className="form-field">
      <label className="form-label">
        {label}
        {required && <span className="form-required" aria-hidden="true">*</span>}
      </label>
      <input
        className={`form-control form-time${invalid ? ' is-invalid' : ''}`}
        type="time"
        value={value ?? ''}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </div>
  )
}
