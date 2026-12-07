import type { ReactNode } from 'react'
import { Icon } from './Icon'
import type { IconName } from './Icon'

export interface SegmentedOption<V extends string> {
  value: V
  label: ReactNode
  icon?: IconName
}

/**
 * Grupo de botões em que só um fica ativo: período dos gráficos, formato
 * (linha ou barras). `valueAttribute` publica o valor de cada botão como
 * `data-<nome>`, para testes e automações acharem o botão certo.
 */
export function SegmentedControl<V extends string>({
  value,
  options,
  onChange,
  label,
  dataField,
  valueAttribute,
}: {
  value: V
  options: readonly SegmentedOption<V>[]
  onChange: (value: V) => void
  /** Nome do grupo para leitores de tela, ex.: "Formato do gráfico". */
  label: string
  dataField?: string
  valueAttribute?: string
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="segment"
          data-active={value === option.value || undefined}
          aria-pressed={value === option.value}
          data-field={dataField}
          {...(valueAttribute ? { [`data-${valueAttribute}`]: option.value } : {})}
          onClick={() => onChange(option.value)}
        >
          {option.icon && <Icon name={option.icon} />}
          {option.label}
        </button>
      ))}
    </div>
  )
}
