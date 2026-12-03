import { PERIOD_FILTERS } from '../../lib/portfolio'
import type { PeriodKey } from '../../lib/portfolio'

/** Seletor de período (3 meses, 1 ano, 5 anos, Tudo) usado nos gráficos. */
export function PeriodFilter({
  value,
  onChange,
  label,
  dataField,
}: {
  value: PeriodKey
  onChange: (period: PeriodKey) => void
  /** Nome do grupo para leitores de tela, ex.: "Período das aplicações". */
  label: string
  dataField?: string
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {PERIOD_FILTERS.map((filter) => (
        <button
          key={filter.key}
          type="button"
          className="segment"
          data-active={value === filter.key || undefined}
          aria-pressed={value === filter.key}
          data-field={dataField}
          data-period={filter.key}
          onClick={() => onChange(filter.key)}
        >
          {filter.label}
        </button>
      ))}
    </div>
  )
}
