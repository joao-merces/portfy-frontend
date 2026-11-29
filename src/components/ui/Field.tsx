import type { KeyboardEvent } from 'react'

interface FieldProps {
  id: string
  label: string
  type?: string
  value: string
  placeholder?: string
  autoComplete?: string
  dataField?: string
  inputMode?: 'decimal' | 'numeric' | 'text'
  min?: number | string
  max?: number | string
  step?: number | string
  required?: boolean
  error?: string
  ariaAutocomplete?: 'list'
  ariaControls?: string
  ariaExpanded?: boolean
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  onBlur?: () => void
  onChange: (value: string) => void
}

export function Field({
  id,
  label,
  type = 'text',
  value,
  placeholder,
  autoComplete,
  dataField,
  inputMode,
  min,
  max,
  step,
  required = false,
  error,
  ariaAutocomplete,
  ariaControls,
  ariaExpanded,
  onKeyDown,
  onBlur,
  onChange,
}: FieldProps) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <input
        className="field-input"
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        data-field={dataField ?? id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-autocomplete={ariaAutocomplete}
        aria-controls={ariaControls}
        aria-expanded={ariaExpanded}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <span className="notice field-notice" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </label>
  )
}
