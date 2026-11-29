interface ChartTooltipRow {
  label: string
  value: string
  color?: string
  tone?: 'gain' | 'loss'
}

export function ChartTooltip({
  title,
  left,
  top,
  rows,
  large = false,
}: {
  title: string
  left: number
  top: number
  rows: ChartTooltipRow[]
  large?: boolean
}) {
  return (
    <div
      className={`chart-tooltip${large ? ' chart-tooltip--large' : ''}`}
      style={{ left: `${left}%`, top: `${top}%` }}
      role="status"
    >
      <span className="chart-tooltip-title">{title}</span>
      {rows.map((row) => (
        <span className="chart-tooltip-row" key={row.label}>
          {row.color && (
            <span className="chart-tooltip-dot" style={{ background: row.color }} aria-hidden="true" />
          )}
          <span className="chart-tooltip-label">{row.label}</span>
          <span
            className={`chart-tooltip-value num${row.tone ? ` cell-${row.tone === 'gain' ? 'buy' : 'sell'}` : ''}`}
          >
            {row.value}
          </span>
        </span>
      ))}
    </div>
  )
}
