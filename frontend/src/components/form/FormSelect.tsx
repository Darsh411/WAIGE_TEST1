import './FormField.css'

interface FormSelectProps {
  label: string
  value?: string
  options: { value: string; label: string }[]
  placeholder?: string
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  error?: string
  onChange?: (value: string) => void
}

export default function FormSelect({
  label,
  value,
  options,
  placeholder,
  disabled,
  required,
  invalid,
  error,
  onChange,
}: FormSelectProps) {
  const showInvalid = invalid || !!error

  return (
    <div className="form-field">
      <label className="form-label">
        {label}
        {required && <span className="form-required" aria-hidden="true">*</span>}
      </label>
      <select
        className={`form-control form-select${showInvalid ? ' is-invalid' : ''}`}
        value={value}
        disabled={disabled}
        aria-invalid={showInvalid}
        onChange={(e) => onChange?.(e.target.value)}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
