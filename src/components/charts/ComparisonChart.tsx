import { useEffect, useRef, useState } from 'react'
import { animate, createScope, svg } from 'animejs'
import { EASE, MOTION } from '../../lib/motion'
import { ChartTooltip } from './ChartTooltip'
import { ChartGridLines, ChartYAxis } from './ChartAxes'
import { EvolutionTimes } from './EvolutionTimes'
import { divergingScale, slotCenter } from './chartScale'
import { hitAreas } from './hitAreas'
import { formatMonth, formatSignedPercent } from '../../lib/format'

const WIDTH = 1000
const HEIGHT = 300
const TOP = 14
const BOTTOM = 286

export interface ComparisonSeries {
  key: string
  label: string
  color: string
  /** Rentabilidade acumulada (%) por mês (AAAA-MM). */
  values: ReadonlyMap<string, number>
  /** A linha principal (a carteira) fica mais grossa. */
  primary?: boolean
}

const axisFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** Rentabilidade acumulada da carteira e dos índices, mês a mês, em linhas. */
export function ComparisonChart({
  months,
  series,
}: {
  months: { date: Date; month: string }[]
  series: ComparisonSeries[]
}) {
  const root = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const values = series.flatMap((item) => [...item.values.values()])
  const scale = divergingScale(Math.max(0, ...values), Math.max(0, ...values.map((value) => -value)))
  const span = scale.max - scale.min || 1
  const yFor = (value: number): number => BOTTOM - ((value - scale.min) / span) * (BOTTOM - TOP)
  const xFor = (index: number): number => slotCenter(index, months.length, WIDTH)
  const hits = hitAreas(months.map((_, index) => xFor(index)), WIDTH)

  // Uma linha por série; meses sem dado quebram a linha.
  const paths = series.map((item) => {
    let path = ''
    let open = false
    months.forEach(({ month }, index) => {
      const value = item.values.get(month)
      if (value === undefined) {
        open = false
        return
      }
      path += `${open ? 'L' : 'M'}${xFor(index).toFixed(1)} ${yFor(value).toFixed(1)} `
      open = true
    })
    return { item, path: path.trim() }
  })

  const seriesKey = series.map((item) => item.key).join('|')
  useEffect(() => {
    if (!root.current || reduced || months.length < 2) return
    const container = root.current
    const scope = createScope({ root }).add(() => {
      const drawable = svg.createDrawable(container.querySelectorAll<SVGPathElement>('.comparison-line'))
      animate(drawable, { draw: ['0 0', '0 1'], duration: MOTION.draw, ease: EASE.draw })
    })
    return () => scope.revert()
  }, [months, seriesKey, reduced])

  const active = hovered === null ? null : months[hovered]
  const rows = active
    ? series
        .map((item) => ({ item, value: item.values.get(active.month) }))
        .filter((row): row is { item: ComparisonSeries; value: number } => row.value !== undefined)
        .sort((a, b) => b.value - a.value)
        .map(({ item, value }) => ({
          label: item.label,
          value: formatSignedPercent(value),
          color: item.color,
          tone: value >= 0 ? ('gain' as const) : ('loss' as const),
        }))
    : []
  const tooltipLeft = hovered === null ? 0 : Math.min(85, Math.max(15, (xFor(hovered) / WIDTH) * 100))
  const tooltipTop =
    active === null
      ? 0
      : Math.max(
          8,
          (Math.min(...series.map((item) => yFor(item.values.get(active.month) ?? scale.min))) / HEIGHT) * 100,
        )

  const last = months[months.length - 1]
  const description = last
    ? `Rentabilidade acumulada até ${formatMonth(last.date)}: ${series
        .map((item) => `${item.label} ${formatSignedPercent(item.values.get(last.month) ?? null)}`)
        .join(', ')}.`
    : 'Sem dados no período.'

  return (
    <div className="chart-frame chart-frame--evolution" ref={root}>
      <ChartYAxis
        ticks={scale.ticks}
        yFor={yFor}
        height={HEIGHT}
        format={(value) => `${axisFormatter.format(value)}%`}
      />
      <div className="chart-plot">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={description}
          data-hovering={hovered !== null || undefined}
        >
          <ChartGridLines ticks={scale.ticks} yFor={yFor} width={WIDTH} />
          {hovered !== null && (
            <line className="chart-guide" x1={xFor(hovered)} x2={xFor(hovered)} y1={TOP} y2={BOTTOM} />
          )}
          {paths.map(({ item, path }) =>
            path ? (
              <path
                key={item.key}
                className={`chart-line comparison-line${item.primary ? ' comparison-line--primary' : ''}`}
                d={path}
                style={{ stroke: item.color }}
              />
            ) : null,
          )}
          {hovered !== null &&
            series.map((item) => {
              const value = item.values.get(months[hovered].month)
              return value === undefined ? null : (
                <circle
                  key={item.key}
                  className="comparison-dot"
                  cx={xFor(hovered)}
                  cy={yFor(value)}
                  r={item.primary ? 4.5 : 3.5}
                  style={{ fill: item.color }}
                />
              )
            })}
          {months.map(({ month }, index) => (
            <rect
              className="chart-hit"
              key={`hit-${month}`}
              x={hits[index].x}
              y={TOP}
              width={hits[index].width}
              height={BOTTOM - TOP}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
        </svg>
        {active && rows.length > 0 && (
          <ChartTooltip title={formatMonth(active.date)} left={tooltipLeft} top={tooltipTop} rows={rows} large />
        )}
      </div>
      <EvolutionTimes points={months} xPercentFor={(index) => (xFor(index) / WIDTH) * 100} allowRotated />
    </div>
  )
}
