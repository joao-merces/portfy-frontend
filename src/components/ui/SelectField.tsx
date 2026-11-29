interface SelectOption {
  value: string
  label: string
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  options: readonly SelectOption[]
  dataField?: string
  error?: string
  onChange: (value: string) => void
}

export function SelectField({
  id,
  label,
  value,
  options,
  dataField,
  error,
  onChange,
}: SelectFieldProps) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <select
        className="field-input field-select"
        id={id}
        value={value}
        data-field={dataField ?? id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <span className="notice field-notice" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </label>
  )
}
