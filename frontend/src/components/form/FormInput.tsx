import './FormField.css'

interface FormInputProps {
  label: string
  value?: string
  placeholder?: string
  readOnly?: boolean
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  error?: string
  onChange?: (value: string) => void
}

export default function FormInput({
  label,
  value,
  placeholder,
  readOnly,
  disabled,
  required,
  invalid,
  error,
  onChange,
}: FormInputProps) {
  const showInvalid = invalid || !!error

  return (
    <div className="form-field">
      <label className="form-label">
        {label}
        {required && <span className="form-required" aria-hidden="true">*</span>}
      </label>
      <input
        className={`form-control${showInvalid ? ' is-invalid' : ''}`}
        type="text"
        value={value}
        placeholder={placeholder}
        readOnly={readOnly}
        disabled={disabled}
        aria-invalid={showInvalid}
        onChange={(e) => onChange?.(e.target.value)}
      />
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
