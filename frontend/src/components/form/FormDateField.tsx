import PopoverDateField from './PopoverDateField'

interface FormDateFieldProps {
  label: string
  value?: string
  placeholder?: string
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  error?: string
  onChange?: (value: string) => void
}

/**
 * Date field backed by the custom popover calendar UI (see PopoverDateField)
 * instead of the native browser date picker, so the look is consistent and
 * theme-aware across the app.
 */
export default function FormDateField(props: FormDateFieldProps) {
  return <PopoverDateField {...props} />
}
