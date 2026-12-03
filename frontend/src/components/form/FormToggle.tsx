import './FormField.css'

interface FormToggleProps {
  label: string
  checked?: boolean
  onChange?: (checked: boolean) => void
}

export default function FormToggle({
  label,
  checked = false,
  onChange,
}: FormToggleProps) {
  return (
    <div className="form-field">
      <span className="form-label">{label}</span>
      <div className="form-toggle-wrap">
        <button
          type="button"
          className={`form-toggle${checked ? ' on' : ''}`}
          role="switch"
          aria-checked={checked}
          onClick={() => onChange?.(!checked)}
        />
        <span className="form-toggle-label">{checked ? 'Yes' : 'No'}</span>
      </div>
    </div>
  )
}
