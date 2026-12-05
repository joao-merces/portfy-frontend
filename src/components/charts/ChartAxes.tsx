import { formatAxisMoney } from '../../lib/format'

interface ChartYAxisProps {
  ticks: number[]
  yFor: (value: number) => number
  height: number
  /** Formato dos rótulos; padrão: dinheiro compacto. */
  format?: (value: number) => string
}

/** Rótulos do eixo Y alinhados às linhas de grade do SVG. */
export function ChartYAxis({ ticks, yFor, height, format = formatAxisMoney }: ChartYAxisProps) {
  const labels = ticks.map((tick) => ({ tick, label: format(tick) }))

  return (
    <div className="chart-y-axis num" aria-hidden="true">
      {/* Define a largura da coluna pelo maior rótulo, evitando cortes. */}
      <span className="chart-y-axis-sizer">
        {labels.map(({ tick, label }) => (
          <span key={tick}>{label}</span>
        ))}
      </span>
      {labels.map(({ tick, label }) => (
        <span
          className="chart-y-tick"
          key={tick}
          style={{ top: `${(yFor(tick) / height) * 100}%` }}
        >
          {label}
        </span>
      ))}
    </div>
  )
}

interface ChartGridLinesProps {
  ticks: number[]
  yFor: (value: number) => number
  width: number
}

export function ChartGridLines({ ticks, yFor, width }: ChartGridLinesProps) {
  return (
    <>
      {ticks.map((tick) => (
        <line
          className={tick === 0 ? 'chart-grid-line chart-grid-line--base' : 'chart-grid-line'}
          key={tick}
          x1="0"
          y1={yFor(tick)}
          x2={width}
          y2={yFor(tick)}
        />
      ))}
    </>
  )
}
