import { useId } from 'react'

export const ALL_CLASSES = ''

/**
 * Escolhe o que a rosca mostra: a divisão por classe ou os ativos de uma
 * classe. Só lista as classes recebidas (as que a pessoa tem).
 */
export function DonutFilter({
  value,
  classes,
  onChange,
  dataField,
}: {
  value: string
  classes: readonly { type: string; label: string }[]
  onChange: (value: string) => void
  dataField?: string
}) {
  const id = useId()
  if (classes.length === 0) return null

  return (
    <label className="donut-filter" htmlFor={id}>
      <span>Mostrar</span>
      <select
        id={id}
        className="donut-filter-select"
        value={value}
        data-field={dataField}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value={ALL_CLASSES}>Todas as classes</option>
        {classes.map((item) => (
          <option key={item.type} value={item.type}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  )
}
