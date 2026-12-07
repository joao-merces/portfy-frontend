import { PERIOD_FILTERS } from '../../lib/portfolio'
import type { PeriodKey } from '../../lib/portfolio'
import { SegmentedControl } from './SegmentedControl'

const PERIOD_OPTIONS = PERIOD_FILTERS.map((filter) => ({ value: filter.key, label: filter.label }))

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
    <SegmentedControl
      value={value}
      options={PERIOD_OPTIONS}
      onChange={onChange}
      label={label}
      dataField={dataField}
      valueAttribute="period"
    />
  )
}
